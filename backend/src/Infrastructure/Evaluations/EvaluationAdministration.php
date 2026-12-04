<?php

declare(strict_types=1);

namespace App\Infrastructure\Evaluations;

use App\Http\ApiException;
use App\Support\Uuid;
use DateTimeImmutable;
use PDO;
use Throwable;

final class EvaluationAdministration
{
    public function __construct(private readonly PDO $connection)
    {
    }

    /**
     * @return list<array{id: string, name: string, description: ?string, isActive: bool}>
     */
    public function listTypes(): array
    {
        $statement = $this->connection->query(
            'SELECT id, name, description, is_active FROM evaluation_types '
            . 'ORDER BY is_active DESC, name ASC, id ASC',
        );

        return array_map(
            static fn (array $row): array => [
                'id' => (string) $row['id'],
                'name' => (string) $row['name'],
                'description' => $row['description'] === null
                    ? null
                    : (string) $row['description'],
                'isActive' => (bool) $row['is_active'],
            ],
            $statement->fetchAll(),
        );
    }

    /**
     * @return array{id: string, name: string, description: ?string, isActive: bool}
     */
    public function createType(string $actorId, array $payload): array
    {
        $this->assertKnownFields($payload, ['name', 'description']);
        $name = $this->requiredText($payload['name'] ?? null, 'El nombre del tipo', 160);
        $description = $this->optionalText(
            $payload['description'] ?? null,
            'La descripción',
            2000,
        );
        $id = Uuid::v4();

        $this->transaction(function () use ($actorId, $id, $name, $description): void {
            $this->assertUniqueTypeName($name);
            $statement = $this->connection->prepare(
                'INSERT INTO evaluation_types (id, name, description) '
                . 'VALUES (:id, :name, :description)',
            );
            $statement->execute([
                'id' => $id,
                'name' => $name,
                'description' => $description,
            ]);
            $this->writeAudit(
                $actorId,
                $id,
                'evaluation_type_created',
                null,
                ['name' => $name],
            );
        });

        return ['id' => $id, 'name' => $name, 'description' => $description, 'isActive' => true];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{id: string, name: string, description: ?string, isActive: bool}
     */
    public function updateType(string $actorId, string $typeId, array $payload): array
    {
        $this->assertUuid($typeId);
        $this->assertKnownFields($payload, ['name', 'description', 'isActive']);
        if ($payload === []) {
            throw new ApiException('Indica los cambios del tipo de evaluación.', 422);
        }

        return $this->transaction(function () use ($actorId, $typeId, $payload): array {
            $statement = $this->connection->prepare(
                'SELECT id, name, description, is_active FROM evaluation_types '
                . 'WHERE id = :id FOR UPDATE',
            );
            $statement->execute(['id' => $typeId]);
            $current = $statement->fetch();
            if ($current === false) {
                throw new ApiException('No se encontró el tipo de evaluación.', 404);
            }

            $name = array_key_exists('name', $payload)
                ? $this->requiredText($payload['name'], 'El nombre del tipo', 160)
                : (string) $current['name'];
            $description = array_key_exists('description', $payload)
                ? $this->optionalText($payload['description'], 'La descripción', 2000)
                : ($current['description'] === null ? null : (string) $current['description']);
            $isActive = array_key_exists('isActive', $payload)
                ? $this->requiredBoolean($payload['isActive'], 'El estado')
                : (bool) $current['is_active'];

            if ($name !== (string) $current['name']) {
                $this->assertUniqueTypeName($name, $typeId);
            }

            $update = $this->connection->prepare(
                'UPDATE evaluation_types SET name = :name, description = :description, '
                . 'is_active = :is_active WHERE id = :id',
            );
            $update->execute([
                'name' => $name,
                'description' => $description,
                'is_active' => $isActive ? 1 : 0,
                'id' => $typeId,
            ]);
            $this->writeAudit(
                $actorId,
                $typeId,
                'evaluation_type_updated',
                ['name' => (string) $current['name'], 'isActive' => (bool) $current['is_active']],
                ['name' => $name, 'isActive' => $isActive],
            );

            return [
                'id' => $typeId,
                'name' => $name,
                'description' => $description,
                'isActive' => $isActive,
            ];
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listTemplates(): array
    {
        $statement = $this->connection->query(
            'SELECT t.id, t.evaluation_type_id, t.name, t.description, t.is_active, '
            . 'ty.name AS type_name, v.id AS template_version_id, v.version_number, '
            . 'v.criteria_json, v.max_score, v.template_name_snapshot, '
            . 'v.template_description_snapshot, v.evaluation_type_name_snapshot '
            . 'FROM evaluation_templates t '
            . 'JOIN evaluation_types ty ON ty.id = t.evaluation_type_id '
            . 'LEFT JOIN evaluation_template_versions v ON v.template_id = t.id '
            . 'AND v.version_number = ('
            . 'SELECT MAX(latest.version_number) FROM evaluation_template_versions latest '
            . 'WHERE latest.template_id = t.id'
            . ') '
            . 'ORDER BY t.is_active DESC, ty.name ASC, t.name ASC',
        );
        $templates = [];
        foreach ($statement->fetchAll() as $row) {
            $templates[] = $this->formatTemplate($row);
        }

        return $templates;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function saveTemplate(string $actorId, ?string $templateId, array $payload): array
    {
        if ($templateId !== null) {
            $this->assertUuid($templateId);
        }
        $this->assertKnownFields(
            $payload,
            ['evaluationTypeId', 'name', 'description', 'isActive', 'criteria'],
        );
        $typeId = $payload['evaluationTypeId'] ?? null;
        if (!is_string($typeId)) {
            throw new ApiException('Selecciona el tipo de evaluación.', 422);
        }
        $this->assertUuid($typeId);
        $name = $this->requiredText($payload['name'] ?? null, 'El nombre de la plantilla', 200);
        $description = $this->optionalText(
            $payload['description'] ?? null,
            'La descripción',
            2000,
        );
        $isActive = array_key_exists('isActive', $payload)
            ? $this->requiredBoolean($payload['isActive'], 'El estado')
            : true;
        $criteria = $this->validateCriteria($payload['criteria'] ?? null);
        $id = $templateId ?? Uuid::v4();

        $this->transaction(function () use (
            $actorId,
            $id,
            $templateId,
            $typeId,
            $name,
            $description,
            $isActive,
            $criteria,
        ): void {
            $type = $this->connection->prepare(
                'SELECT id, name FROM evaluation_types WHERE id = :id AND is_active = 1',
            );
            $type->execute(['id' => $typeId]);
            $evaluationType = $type->fetch();
            if ($evaluationType === false) {
                throw new ApiException('El tipo de evaluación no está disponible.', 422);
            }

            if ($templateId === null) {
                $insert = $this->connection->prepare(
                    'INSERT INTO evaluation_templates '
                    . '(id, evaluation_type_id, name, description, is_active) '
                    . 'VALUES (:id, :type_id, :name, :description, :is_active)',
                );
                $insert->execute([
                    'id' => $id,
                    'type_id' => $typeId,
                    'name' => $name,
                    'description' => $description,
                    'is_active' => $isActive ? 1 : 0,
                ]);
                $versionNumber = 1;
            } else {
                $lock = $this->connection->prepare(
                    'SELECT id FROM evaluation_templates WHERE id = :id FOR UPDATE',
                );
                $lock->execute(['id' => $id]);
                if ($lock->fetchColumn() === false) {
                    throw new ApiException('No se encontró la plantilla de evaluación.', 404);
                }

                $update = $this->connection->prepare(
                    'UPDATE evaluation_templates SET evaluation_type_id = :type_id, name = :name, '
                    . 'description = :description, is_active = :is_active WHERE id = :id',
                );
                $update->execute([
                    'type_id' => $typeId,
                    'name' => $name,
                    'description' => $description,
                    'is_active' => $isActive ? 1 : 0,
                    'id' => $id,
                ]);
                $latest = $this->connection->prepare(
                    'SELECT COALESCE(MAX(version_number), 0) FROM evaluation_template_versions '
                    . 'WHERE template_id = :id',
                );
                $latest->execute(['id' => $id]);
                $versionNumber = (int) $latest->fetchColumn() + 1;
            }

            $maxScore = $this->criteriaMaximum($criteria);
            $version = $this->connection->prepare(
                'INSERT INTO evaluation_template_versions '
                . '(id, template_id, evaluation_type_id_snapshot, template_name_snapshot, '
                . 'template_description_snapshot, evaluation_type_name_snapshot, version_number, '
                . 'questions_possible, max_score, scoring_method, scoring_parameters, criteria_json) '
                . 'VALUES (:id, :template_id, :type_id, :template_name, :template_description, '
                . ':type_name, :version_number, :questions_possible, :max_score, '
                . '\'criteria\', NULL, :criteria_json)',
            );
            $version->execute([
                'id' => Uuid::v4(),
                'template_id' => $id,
                'type_id' => $typeId,
                'template_name' => $name,
                'template_description' => $description,
                'type_name' => (string) $evaluationType['name'],
                'version_number' => $versionNumber,
                'questions_possible' => count($criteria),
                'max_score' => $maxScore,
                'criteria_json' => json_encode(
                    $criteria,
                    JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
                ),
            ]);
            $this->writeAudit(
                $actorId,
                $id,
                $templateId === null ? 'evaluation_template_created' : 'evaluation_template_version_created',
                null,
                ['versionNumber' => $versionNumber, 'criteriaCount' => count($criteria)],
            );
        });

        $saved = array_values(array_filter(
            $this->listTemplates(),
            static fn (array $template): bool => $template['id'] === $id,
        ));
        if ($saved === []) {
            throw new ApiException('No se pudo consultar la plantilla guardada.', 500);
        }

        return $saved[0];
    }

    /**
     * @param array{search: string, status: string, dateFrom: ?string, dateTo: ?string, typeId: ?string, page: int, perPage: int} $filters
     * @return array{items: list<array<string, mixed>>, pagination: array{page: int, perPage: int, total: int, pageCount: int}}
     */
    public function listApplications(array $filters): array
    {
        $search = trim($filters['search']);
        if ($this->textLength($search) > 100) {
            throw new ApiException('La búsqueda no puede superar 100 caracteres.', 422);
        }
        if (!in_array($filters['status'], ['all', 'open', 'closed'], true)) {
            throw new ApiException('El filtro de estado no es válido.', 422);
        }
        $dateFrom = $this->filterDate($filters['dateFrom'], 'Fecha inicial');
        $dateTo = $this->filterDate($filters['dateTo'], 'Fecha final');
        if ($dateFrom !== null && $dateTo !== null && $dateFrom > $dateTo) {
            throw new ApiException('El periodo de fechas no es válido.', 422);
        }
        if ($filters['typeId'] !== null) {
            $this->assertUuid($filters['typeId']);
        }
        $this->assertPagination($filters['page'], $filters['perPage']);

        [$where, $parameters] = $this->applicationConditions(
            $search,
            $filters['status'],
            $dateFrom,
            $dateTo,
            $filters['typeId'],
        );
        $count = $this->connection->prepare(
            'SELECT COUNT(*) FROM evaluation_applications a '
            . 'JOIN evaluation_template_versions v ON v.id = a.template_version_id '
            . $where,
        );
        $count->execute($parameters);
        $total = (int) $count->fetchColumn();

        $statement = $this->connection->prepare(
            'SELECT a.id, a.template_version_id, a.application_date, a.title, a.notes, '
            . 'a.status, a.created_by, a.closed_by, a.closed_at, a.created_at, a.updated_at, '
            . 'v.version_number, v.template_name_snapshot, v.evaluation_type_name_snapshot, '
            . 'v.max_score, COUNT(r.id) AS participant_count, '
            . 'SUM(r.evaluated_at IS NOT NULL) AS evaluated_count, '
            . 'SUM(r.score IS NOT NULL) AS scored_count, AVG(r.score) AS average_score '
            . 'FROM evaluation_applications a '
            . 'JOIN evaluation_template_versions v ON v.id = a.template_version_id '
            . 'LEFT JOIN evaluation_results r ON r.application_id = a.id'
            . $where
            . ' GROUP BY a.id, a.template_version_id, a.application_date, a.title, a.notes, '
            . 'a.status, a.created_by, a.closed_by, a.closed_at, a.created_at, a.updated_at, '
            . 'v.version_number, v.template_name_snapshot, v.evaluation_type_name_snapshot, v.max_score '
            . 'ORDER BY a.application_date DESC, a.created_at DESC, a.id DESC '
            . 'LIMIT :limit OFFSET :offset',
        );
        $this->bindParameters($statement, $parameters);
        $statement->bindValue(':limit', $filters['perPage'], PDO::PARAM_INT);
        $statement->bindValue(
            ':offset',
            ($filters['page'] - 1) * $filters['perPage'],
            PDO::PARAM_INT,
        );
        $statement->execute();

        $items = [];
        foreach ($statement->fetchAll() as $row) {
            $items[] = [
                'id' => (string) $row['id'],
                'templateVersionId' => (string) $row['template_version_id'],
                'templateName' => (string) $row['template_name_snapshot'],
                'evaluationTypeName' => (string) $row['evaluation_type_name_snapshot'],
                'versionNumber' => (int) $row['version_number'],
                'applicationDate' => (string) $row['application_date'],
                'title' => $row['title'] === null ? '' : (string) $row['title'],
                'notes' => $row['notes'] === null ? null : (string) $row['notes'],
                'status' => (string) $row['status'],
                'createdBy' => (string) $row['created_by'],
                'closedBy' => $row['closed_by'] === null ? null : (string) $row['closed_by'],
                'closedAt' => $row['closed_at'] === null ? null : (string) $row['closed_at'],
                'createdAt' => (string) $row['created_at'],
                'updatedAt' => (string) $row['updated_at'],
                'participantCount' => (int) $row['participant_count'],
                'evaluatedCount' => (int) $row['evaluated_count'],
                'scoredCount' => (int) $row['scored_count'],
                'averageScore' => $row['average_score'] === null
                    ? null
                    : (float) $row['average_score'],
                'maxScore' => $row['max_score'] === null ? null : (float) $row['max_score'],
            ];
        }

        return [
            'items' => $items,
            'pagination' => [
                'page' => $filters['page'],
                'perPage' => $filters['perPage'],
                'total' => $total,
                'pageCount' => max(1, (int) ceil($total / $filters['perPage'])),
            ],
        ];
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function createApplication(string $actorId, array $payload): string
    {
        $this->assertKnownFields(
            $payload,
            ['templateId', 'applicationDate', 'title', 'notes', 'participantIds'],
        );
        $templateId = $payload['templateId'] ?? null;
        if (!is_string($templateId)) {
            throw new ApiException('Selecciona una plantilla.', 422);
        }
        $this->assertUuid($templateId);
        $applicationDate = $this->requiredDate(
            $payload['applicationDate'] ?? null,
            'La fecha de aplicación',
        );
        $title = $this->optionalText($payload['title'] ?? null, 'El título', 200);
        $notes = $this->optionalText($payload['notes'] ?? null, 'Las observaciones generales', 4000);
        $participantIds = $this->participantIds($payload['participantIds'] ?? null);
        if ($participantIds === []) {
            throw new ApiException('Selecciona al menos un monaguillo participante.', 422);
        }
        $applicationId = Uuid::v4();

        $this->transaction(function () use (
            $actorId,
            $templateId,
            $applicationDate,
            $title,
            $notes,
            $participantIds,
            $applicationId,
        ): void {
            $template = $this->connection->prepare(
                'SELECT t.id FROM evaluation_templates t '
                . 'JOIN evaluation_types ty ON ty.id = t.evaluation_type_id '
                . 'WHERE t.id = :id AND t.is_active = 1 AND ty.is_active = 1',
            );
            $template->execute(['id' => $templateId]);
            if ($template->fetchColumn() === false) {
                throw new ApiException('La plantilla no está disponible.', 422);
            }
            $version = $this->connection->prepare(
                'SELECT id FROM evaluation_template_versions '
                . 'WHERE template_id = :template_id ORDER BY version_number DESC LIMIT 1',
            );
            $version->execute(['template_id' => $templateId]);
            $versionId = $version->fetchColumn();
            if (!is_string($versionId)) {
                throw new ApiException('La plantilla no tiene una versión utilizable.', 422);
            }

            $insert = $this->connection->prepare(
                'INSERT INTO evaluation_applications '
                . '(id, template_version_id, application_date, title, notes, created_by) '
                . 'VALUES (:id, :version_id, :application_date, :title, :notes, :created_by)',
            );
            $insert->execute([
                'id' => $applicationId,
                'version_id' => $versionId,
                'application_date' => $applicationDate,
                'title' => $title,
                'notes' => $notes,
                'created_by' => $actorId,
            ]);

            $memberQuery = $this->connection->prepare(
                "SELECT id FROM monaguillos WHERE id = :id AND status = 'active'",
            );
            $insertResult = $this->connection->prepare(
                'INSERT INTO evaluation_results (id, application_id, monaguillo_id) '
                . 'VALUES (:id, :application_id, :monaguillo_id)',
            );
            foreach ($participantIds as $participantId) {
                $memberQuery->execute(['id' => $participantId]);
                if ($memberQuery->fetchColumn() === false) {
                    throw new ApiException(
                        'Todos los participantes deben tener expedientes activos.',
                        422,
                    );
                }
                $insertResult->execute([
                    'id' => Uuid::v4(),
                    'application_id' => $applicationId,
                    'monaguillo_id' => $participantId,
                ]);
            }
            $this->writeAudit(
                $actorId,
                $applicationId,
                'evaluation_application_created',
                null,
                [
                    'templateVersionId' => $versionId,
                    'participantCount' => count($participantIds),
                ],
            );
        });

        return $applicationId;
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function updateApplication(string $actorId, string $applicationId, array $payload): void
    {
        $this->assertUuid($applicationId);
        $this->assertKnownFields($payload, ['applicationDate', 'title', 'notes']);
        if ($payload === []) {
            throw new ApiException('Indica los cambios de la aplicación.', 422);
        }

        $this->transaction(function () use ($actorId, $applicationId, $payload): void {
            $statement = $this->connection->prepare(
                'SELECT application_date, title, notes, status FROM evaluation_applications '
                . 'WHERE id = :id AND archived_at IS NULL FOR UPDATE',
            );
            $statement->execute(['id' => $applicationId]);
            $current = $statement->fetch();
            if ($current === false) {
                throw new ApiException('No se encontró la aplicación.', 404);
            }
            if ($current['status'] !== 'open') {
                throw new ApiException('Reabre la aplicación antes de editarla.', 409);
            }
            $date = array_key_exists('applicationDate', $payload)
                ? $this->requiredDate($payload['applicationDate'], 'La fecha de aplicación')
                : (string) $current['application_date'];
            $title = array_key_exists('title', $payload)
                ? $this->optionalText($payload['title'], 'El título', 200)
                : ($current['title'] === null ? null : (string) $current['title']);
            $notes = array_key_exists('notes', $payload)
                ? $this->optionalText($payload['notes'], 'Las observaciones generales', 4000)
                : ($current['notes'] === null ? null : (string) $current['notes']);
            $update = $this->connection->prepare(
                'UPDATE evaluation_applications SET application_date = :date, title = :title, '
                . 'notes = :notes, version = version + 1 WHERE id = :id',
            );
            $update->execute([
                'date' => $date,
                'title' => $title,
                'notes' => $notes,
                'id' => $applicationId,
            ]);
            $this->writeAudit(
                $actorId,
                $applicationId,
                'evaluation_application_updated',
                null,
                ['applicationDate' => $date],
            );
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function showApplication(string $applicationId, bool $includeObservations): array
    {
        $this->assertUuid($applicationId);
        $statement = $this->connection->prepare(
            'SELECT a.id, a.template_version_id, a.application_date, a.title, a.notes, '
            . 'a.status, a.created_by, a.closed_by, a.closed_at, a.created_at, a.updated_at, '
            . 'v.version_number, v.template_name_snapshot, v.template_description_snapshot, '
            . 'v.evaluation_type_name_snapshot, v.criteria_json, v.max_score '
            . 'FROM evaluation_applications a '
            . 'JOIN evaluation_template_versions v ON v.id = a.template_version_id '
            . 'WHERE a.id = :id AND a.archived_at IS NULL',
        );
        $statement->execute(['id' => $applicationId]);
        $row = $statement->fetch();
        if ($row === false) {
            throw new ApiException('No se encontró la aplicación.', 404);
        }
        $criteria = $this->decodeCriteria($row['criteria_json']);
        $participants = $this->connection->prepare(
            'SELECT r.id AS result_id, r.monaguillo_id, m.first_name, m.last_name, m.status, '
            . 'r.answers_json, r.observation, r.score, r.evaluated_at, evaluator.username AS evaluated_by '
            . 'FROM evaluation_results r '
            . 'JOIN monaguillos m ON m.id = r.monaguillo_id '
            . 'LEFT JOIN users evaluator ON evaluator.id = r.evaluated_by '
            . 'WHERE r.application_id = :application_id '
            . 'ORDER BY m.last_name ASC, m.first_name ASC, m.id ASC',
        );
        $participants->execute(['application_id' => $applicationId]);
        $items = [];
        foreach ($participants->fetchAll() as $participant) {
            $items[] = [
                'resultId' => (string) $participant['result_id'],
                'monaguilloId' => (string) $participant['monaguillo_id'],
                'fullName' => trim((string) $participant['first_name'] . ' ' . (string) $participant['last_name']),
                'isActive' => $participant['status'] === 'active',
                'result' => $this->formatResult($participant, $criteria, $includeObservations),
            ];
        }

        return [
            'application' => [
                'id' => (string) $row['id'],
                'templateVersionId' => (string) $row['template_version_id'],
                'templateName' => (string) $row['template_name_snapshot'],
                'templateDescription' => $row['template_description_snapshot'] === null
                    ? null
                    : (string) $row['template_description_snapshot'],
                'evaluationTypeName' => (string) $row['evaluation_type_name_snapshot'],
                'versionNumber' => (int) $row['version_number'],
                'criteria' => $criteria,
                'maxScore' => $row['max_score'] === null ? null : (float) $row['max_score'],
                'applicationDate' => (string) $row['application_date'],
                'title' => $row['title'] === null ? '' : (string) $row['title'],
                'notes' => $row['notes'] === null ? null : (string) $row['notes'],
                'status' => (string) $row['status'],
                'createdBy' => (string) $row['created_by'],
                'closedBy' => $row['closed_by'] === null ? null : (string) $row['closed_by'],
                'closedAt' => $row['closed_at'] === null ? null : (string) $row['closed_at'],
                'createdAt' => (string) $row['created_at'],
                'updatedAt' => (string) $row['updated_at'],
            ],
            'participants' => $items,
        ];
    }

    public function setApplicationStatus(
        string $actorId,
        string $applicationId,
        string $status,
    ): void {
        $this->assertUuid($applicationId);
        if (!in_array($status, ['open', 'closed'], true)) {
            throw new ApiException('El estado de la aplicación no es válido.', 422);
        }

        $this->transaction(function () use ($actorId, $applicationId, $status): void {
            $statement = $this->connection->prepare(
                'SELECT status FROM evaluation_applications '
                . 'WHERE id = :id AND archived_at IS NULL FOR UPDATE',
            );
            $statement->execute(['id' => $applicationId]);
            $current = $statement->fetchColumn();
            if ($current === false) {
                throw new ApiException('No se encontró la aplicación.', 404);
            }
            if ($current === $status) {
                return;
            }

            if ($status === 'closed') {
                $update = $this->connection->prepare(
                    'UPDATE evaluation_applications SET status = :status, closed_by = :actor, '
                    . 'closed_at = CURRENT_TIMESTAMP, version = version + 1 WHERE id = :id',
                );
                $update->execute([
                    'status' => $status,
                    'actor' => $actorId,
                    'id' => $applicationId,
                ]);
            } else {
                $update = $this->connection->prepare(
                    'UPDATE evaluation_applications SET status = :status, closed_by = NULL, '
                    . 'closed_at = NULL, version = version + 1 WHERE id = :id',
                );
                $update->execute(['status' => $status, 'id' => $applicationId]);
            }
            $this->writeAudit(
                $actorId,
                $applicationId,
                $status === 'closed'
                    ? 'evaluation_application_closed'
                    : 'evaluation_application_reopened',
                ['status' => (string) $current],
                ['status' => $status],
            );
        });
    }

    /**
     * @return list<array{id: string, fullName: string}>
     */
    public function listActiveMonaguillos(string $search): array
    {
        $search = trim($search);
        if ($this->textLength($search) > 100) {
            throw new ApiException('La búsqueda no puede superar 100 caracteres.', 422);
        }
        $statement = $this->connection->prepare(
            "SELECT id, first_name, last_name FROM monaguillos WHERE status = 'active' "
            . 'AND (:search = \'\' OR CONCAT(first_name, \' \', last_name) LIKE :term) '
            . 'ORDER BY last_name ASC, first_name ASC, id ASC',
        );
        $statement->execute([
            'search' => $search,
            'term' => '%' . $search . '%',
        ]);

        return array_map(
            static fn (array $row): array => [
                'id' => (string) $row['id'],
                'fullName' => trim((string) $row['first_name'] . ' ' . (string) $row['last_name']),
            ],
            $statement->fetchAll(),
        );
    }

    /**
     * @return list<array{id: string, fullName: string}>
     */
    public function listEligibleParticipants(string $applicationId): array
    {
        $this->assertUuid($applicationId);
        $exists = $this->connection->prepare(
            'SELECT 1 FROM evaluation_applications WHERE id = :id AND archived_at IS NULL',
        );
        $exists->execute(['id' => $applicationId]);
        if ($exists->fetchColumn() === false) {
            throw new ApiException('No se encontró la aplicación.', 404);
        }
        $statement = $this->connection->prepare(
            'SELECT m.id, m.first_name, m.last_name FROM monaguillos m '
            . "WHERE m.status = 'active' AND NOT EXISTS ("
            . 'SELECT 1 FROM evaluation_results r '
            . 'WHERE r.application_id = :application_id AND r.monaguillo_id = m.id'
            . ') ORDER BY m.last_name ASC, m.first_name ASC, m.id ASC',
        );
        $statement->execute(['application_id' => $applicationId]);

        return array_map(
            static fn (array $row): array => [
                'id' => (string) $row['id'],
                'fullName' => trim((string) $row['first_name'] . ' ' . (string) $row['last_name']),
            ],
            $statement->fetchAll(),
        );
    }

    public function addParticipant(
        string $actorId,
        string $applicationId,
        string $monaguilloId,
    ): void {
        $this->assertUuid($applicationId);
        $this->assertUuid($monaguilloId);
        $this->transaction(function () use ($actorId, $applicationId, $monaguilloId): void {
            $application = $this->connection->prepare(
                'SELECT status FROM evaluation_applications '
                . 'WHERE id = :id AND archived_at IS NULL FOR UPDATE',
            );
            $application->execute(['id' => $applicationId]);
            $status = $application->fetchColumn();
            if ($status === false) {
                throw new ApiException('No se encontró la aplicación.', 404);
            }
            if ($status !== 'open') {
                throw new ApiException('No se pueden agregar participantes a una aplicación cerrada.', 409);
            }
            $member = $this->connection->prepare(
                "SELECT id FROM monaguillos WHERE id = :id AND status = 'active'",
            );
            $member->execute(['id' => $monaguilloId]);
            if ($member->fetchColumn() === false) {
                throw new ApiException('El expediente seleccionado no está activo.', 422);
            }
            $existing = $this->connection->prepare(
                'SELECT 1 FROM evaluation_results '
                . 'WHERE application_id = :application_id AND monaguillo_id = :monaguillo_id',
            );
            $existing->execute([
                'application_id' => $applicationId,
                'monaguillo_id' => $monaguilloId,
            ]);
            if ($existing->fetchColumn() !== false) {
                throw new ApiException('El monaguillo ya participa en esta aplicación.', 409);
            }
            $insert = $this->connection->prepare(
                'INSERT INTO evaluation_results (id, application_id, monaguillo_id) '
                . 'VALUES (:id, :application_id, :monaguillo_id)',
            );
            $insert->execute([
                'id' => Uuid::v4(),
                'application_id' => $applicationId,
                'monaguillo_id' => $monaguilloId,
            ]);
            $this->writeAudit(
                $actorId,
                $applicationId,
                'evaluation_participant_added',
                null,
                ['monaguilloId' => $monaguilloId],
            );
        });
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function saveResult(
        string $actorId,
        string $applicationId,
        string $monaguilloId,
        array $payload,
        bool $canReadObservations,
    ): array {
        $this->assertUuid($applicationId);
        $this->assertUuid($monaguilloId);
        $this->assertKnownFields($payload, ['answers', 'observation']);
        if (!array_key_exists('answers', $payload) && !array_key_exists('observation', $payload)) {
            throw new ApiException('Incluye respuestas u observaciones para guardar.', 422);
        }

        return $this->transaction(function () use (
            $actorId,
            $applicationId,
            $monaguilloId,
            $payload,
            $canReadObservations,
        ): array {
            $application = $this->connection->prepare(
                'SELECT a.status, v.criteria_json, v.max_score '
                . 'FROM evaluation_applications a '
                . 'JOIN evaluation_template_versions v ON v.id = a.template_version_id '
                . 'WHERE a.id = :id AND a.archived_at IS NULL FOR UPDATE',
            );
            $application->execute(['id' => $applicationId]);
            $applicationRow = $application->fetch();
            if ($applicationRow === false) {
                throw new ApiException('No se encontró la aplicación.', 404);
            }
            if ($applicationRow['status'] !== 'open') {
                throw new ApiException('La aplicación está cerrada y no admite cambios.', 409);
            }
            $criteria = $this->decodeCriteria($applicationRow['criteria_json']);
            $criterionById = [];
            foreach ($criteria as $criterion) {
                $criterionById[$criterion['id']] = $criterion;
            }

            $resultQuery = $this->connection->prepare(
                'SELECT id, answers_json, observation, version FROM evaluation_results '
                . 'WHERE application_id = :application_id AND monaguillo_id = :monaguillo_id FOR UPDATE',
            );
            $resultQuery->execute([
                'application_id' => $applicationId,
                'monaguillo_id' => $monaguilloId,
            ]);
            $existing = $resultQuery->fetch();
            if ($existing === false) {
                throw new ApiException('El monaguillo no está inscrito en esta aplicación.', 404);
            }

            $answers = $existing['answers_json'] === null
                ? []
                : $this->decodeAnswers((string) $existing['answers_json']);
            if (array_key_exists('answers', $payload)) {
                $incoming = $payload['answers'];
                if (!is_array($incoming) || ($incoming !== [] && array_is_list($incoming))) {
                    throw new ApiException('Las respuestas deben ser un objeto por criterio.', 422);
                }
                foreach ($incoming as $criterionId => $value) {
                    if (!is_string($criterionId) || !isset($criterionById[$criterionId])) {
                        throw new ApiException('La solicitud contiene un criterio desconocido.', 422);
                    }
                    $criterion = $criterionById[$criterionId];
                    if ($criterion['type'] === 'text' && !$canReadObservations) {
                        throw new ApiException(
                            'No tienes permiso para consultar o modificar respuestas cualitativas.',
                            403,
                        );
                    }
                    if ($value === null) {
                        unset($answers[$criterionId]);
                        continue;
                    }
                    $answers[$criterionId] = $this->validateAnswer($criterion, $value);
                }
            }

            $observation = $existing['observation'] === null
                ? null
                : (string) $existing['observation'];
            if (array_key_exists('observation', $payload)) {
                if (!$canReadObservations) {
                    throw new ApiException(
                        'No tienes permiso para consultar o modificar observaciones individuales.',
                        403,
                    );
                }
                $observation = $this->optionalText(
                    $payload['observation'],
                    'La observación individual',
                    2000,
                );
            }

            $score = $this->calculateScore($criteria, $answers);
            $answersJson = json_encode(
                (object) $answers,
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
            );
            $update = $this->connection->prepare(
                'UPDATE evaluation_results SET answers_json = :answers, observation = :observation, '
                . 'score = :score, questions_possible = :questions_possible, '
                . 'evaluated_by = :evaluated_by, evaluated_at = CURRENT_TIMESTAMP, '
                . 'version = version + 1 WHERE id = :id',
            );
            $update->execute([
                'answers' => $answersJson,
                'observation' => $observation,
                'score' => $score,
                'questions_possible' => count($criteria),
                'evaluated_by' => $actorId,
                'id' => (string) $existing['id'],
            ]);
            $this->writeAudit(
                $actorId,
                (string) $existing['id'],
                'evaluation_result_saved',
                null,
                [
                    'applicationId' => $applicationId,
                    'answeredCount' => count($answers),
                    'scoreAvailable' => $score !== null,
                ],
            );

            return $this->formatResult(
                [
                    'answers_json' => $answersJson,
                    'observation' => $observation,
                    'score' => $score,
                    'evaluated_at' => date('Y-m-d H:i:s'),
                    'evaluated_by' => null,
                ],
                $criteria,
                $canReadObservations,
            );
        });
    }

    /**
     * @param array{dateFrom: ?string, dateTo: ?string, page: int, perPage: int, typeId: ?string} $filters
     * @return array{items: list<array<string, mixed>>, pagination: array{page: int, perPage: int, total: int, pageCount: int}}
     */
    public function history(
        string $monaguilloId,
        array $filters,
        bool $includeObservations,
    ): array {
        $this->assertUuid($monaguilloId);
        $this->assertPagination($filters['page'], $filters['perPage']);
        $member = $this->connection->prepare('SELECT 1 FROM monaguillos WHERE id = :id');
        $member->execute(['id' => $monaguilloId]);
        if ($member->fetchColumn() === false) {
            throw new ApiException('No se encontró el expediente solicitado.', 404);
        }
        $dateFrom = $this->filterDate($filters['dateFrom'], 'Fecha inicial');
        $dateTo = $this->filterDate($filters['dateTo'], 'Fecha final');
        if ($dateFrom !== null && $dateTo !== null && $dateFrom > $dateTo) {
            throw new ApiException('El periodo de fechas no es válido.', 422);
        }
        $typeId = $filters['typeId'];
        if ($typeId !== null) {
            $this->assertUuid($typeId);
        }
        $conditions = ['r.monaguillo_id = :monaguillo_id', 'a.archived_at IS NULL'];
        $parameters = ['monaguillo_id' => $monaguilloId];
        if ($dateFrom !== null) {
            $conditions[] = 'a.application_date >= :date_from';
            $parameters['date_from'] = $dateFrom;
        }
        if ($dateTo !== null) {
            $conditions[] = 'a.application_date <= :date_to';
            $parameters['date_to'] = $dateTo;
        }
        if ($typeId !== null) {
            $conditions[] = 'v.evaluation_type_id_snapshot = :type_id';
            $parameters['type_id'] = $typeId;
        }
        $where = ' WHERE ' . implode(' AND ', $conditions);
        $count = $this->connection->prepare(
            'SELECT COUNT(*) FROM evaluation_results r '
            . 'JOIN evaluation_applications a ON a.id = r.application_id '
            . 'JOIN evaluation_template_versions v ON v.id = a.template_version_id'
            . $where,
        );
        $count->execute($parameters);
        $total = (int) $count->fetchColumn();
        $statement = $this->connection->prepare(
            'SELECT a.id AS application_id, a.application_date, a.title, a.status, '
            . 'v.version_number, v.template_name_snapshot, v.evaluation_type_name_snapshot, '
            . 'v.criteria_json, v.max_score, r.answers_json, r.observation, r.score, '
            . 'r.evaluated_at, r.evaluated_by, evaluator.username AS evaluator_name '
            . 'FROM evaluation_results r '
            . 'JOIN evaluation_applications a ON a.id = r.application_id '
            . 'JOIN evaluation_template_versions v ON v.id = a.template_version_id '
            . 'LEFT JOIN users evaluator ON evaluator.id = r.evaluated_by'
            . $where
            . ' ORDER BY a.application_date DESC, a.created_at DESC, a.id DESC '
            . 'LIMIT :limit OFFSET :offset',
        );
        $this->bindParameters($statement, $parameters);
        $statement->bindValue(':limit', $filters['perPage'], PDO::PARAM_INT);
        $statement->bindValue(
            ':offset',
            ($filters['page'] - 1) * $filters['perPage'],
            PDO::PARAM_INT,
        );
        $statement->execute();
        $items = [];
        foreach ($statement->fetchAll() as $row) {
            $criteria = $this->decodeCriteria($row['criteria_json']);
            $items[] = [
                'applicationId' => (string) $row['application_id'],
                'applicationDate' => (string) $row['application_date'],
                'title' => $row['title'] === null ? '' : (string) $row['title'],
                'status' => (string) $row['status'],
                'templateName' => (string) $row['template_name_snapshot'],
                'evaluationTypeName' => (string) $row['evaluation_type_name_snapshot'],
                'versionNumber' => (int) $row['version_number'],
                'maxScore' => $row['max_score'] === null ? null : (float) $row['max_score'],
                'criteria' => $criteria,
                'result' => $this->formatResult($row, $criteria, $includeObservations),
            ];
        }

        return [
            'items' => $items,
            'pagination' => [
                'page' => $filters['page'],
                'perPage' => $filters['perPage'],
                'total' => $total,
                'pageCount' => max(1, (int) ceil($total / $filters['perPage'])),
            ],
        ];
    }

    /**
     * @param array{dateFrom: ?string, dateTo: ?string} $filters
     * @return array{totalApplications: int, totalScoredResults: int, versions: list<array<string, mixed>>, trend: list<array<string, mixed>>}
     */
    public function statistics(array $filters): array
    {
        $dateFrom = $this->filterDate($filters['dateFrom'], 'Fecha inicial');
        $dateTo = $this->filterDate($filters['dateTo'], 'Fecha final');
        if ($dateFrom !== null && $dateTo !== null && $dateFrom > $dateTo) {
            throw new ApiException('El periodo de fechas no es válido.', 422);
        }
        $conditions = ['a.archived_at IS NULL'];
        $parameters = [];
        if ($dateFrom !== null) {
            $conditions[] = 'a.application_date >= :date_from';
            $parameters['date_from'] = $dateFrom;
        }
        if ($dateTo !== null) {
            $conditions[] = 'a.application_date <= :date_to';
            $parameters['date_to'] = $dateTo;
        }
        $where = ' WHERE ' . implode(' AND ', $conditions);
        $totals = $this->connection->prepare(
            'SELECT COUNT(DISTINCT a.id) AS application_count, '
            . 'SUM(r.score IS NOT NULL) AS scored_count '
            . 'FROM evaluation_applications a '
            . 'LEFT JOIN evaluation_results r ON r.application_id = a.id'
            . $where,
        );
        $totals->execute($parameters);
        $totalRow = $totals->fetch();
        $versionStatement = $this->connection->prepare(
            'SELECT v.id AS template_version_id, v.version_number, '
            . 'v.template_name_snapshot, v.evaluation_type_name_snapshot, v.max_score, '
            . 'COUNT(DISTINCT a.id) AS application_count, SUM(r.score IS NOT NULL) AS scored_count, '
            . 'AVG(r.score) AS average_score '
            . 'FROM evaluation_applications a '
            . 'JOIN evaluation_template_versions v ON v.id = a.template_version_id '
            . 'LEFT JOIN evaluation_results r ON r.application_id = a.id'
            . $where
            . ' GROUP BY v.id, v.version_number, v.template_name_snapshot, '
            . 'v.evaluation_type_name_snapshot, v.max_score '
            . 'ORDER BY v.template_name_snapshot ASC, v.version_number DESC',
        );
        $versionStatement->execute($parameters);
        $versions = [];
        foreach ($versionStatement->fetchAll() as $row) {
            $versions[] = [
                'templateVersionId' => (string) $row['template_version_id'],
                'templateName' => (string) $row['template_name_snapshot'],
                'evaluationTypeName' => (string) $row['evaluation_type_name_snapshot'],
                'versionNumber' => (int) $row['version_number'],
                'maxScore' => $row['max_score'] === null ? null : (float) $row['max_score'],
                'applications' => (int) $row['application_count'],
                'scoredResults' => (int) $row['scored_count'],
                'averageScore' => $row['average_score'] === null
                    ? null
                    : round((float) $row['average_score'], 2),
            ];
        }
        $trendStatement = $this->connection->prepare(
            'SELECT a.application_date, v.id AS template_version_id, '
            . 'v.template_name_snapshot, v.version_number, AVG(r.score) AS average_score, '
            . 'COUNT(r.score) AS scored_count '
            . 'FROM evaluation_applications a '
            . 'JOIN evaluation_template_versions v ON v.id = a.template_version_id '
            . 'JOIN evaluation_results r ON r.application_id = a.id AND r.score IS NOT NULL'
            . $where
            . ' GROUP BY a.application_date, v.id, v.template_name_snapshot, v.version_number '
            . 'ORDER BY a.application_date ASC, v.template_name_snapshot ASC',
        );
        $trendStatement->execute($parameters);
        $trend = [];
        foreach ($trendStatement->fetchAll() as $row) {
            $trend[] = [
                'date' => (string) $row['application_date'],
                'templateVersionId' => (string) $row['template_version_id'],
                'templateName' => (string) $row['template_name_snapshot'],
                'versionNumber' => (int) $row['version_number'],
                'averageScore' => round((float) $row['average_score'], 2),
                'scoredResults' => (int) $row['scored_count'],
            ];
        }

        return [
            'totalApplications' => (int) ($totalRow['application_count'] ?? 0),
            'totalScoredResults' => (int) ($totalRow['scored_count'] ?? 0),
            'versions' => $versions,
            'trend' => $trend,
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @param list<array<string, mixed>> $criteria
     * @return array<string, mixed>
     */
    private function formatResult(array $row, array $criteria, bool $includeObservations): array
    {
        $answers = $row['answers_json'] === null
            ? []
            : $this->decodeAnswers((string) $row['answers_json']);
        $requiredCount = 0;
        $requiredAnswered = 0;
        $answeredCount = 0;
        foreach ($criteria as $criterion) {
            $hasAnswer = array_key_exists($criterion['id'], $answers);
            if ($hasAnswer) {
                $answeredCount++;
            }
            if ($criterion['required']) {
                $requiredCount++;
                if ($hasAnswer) {
                    $requiredAnswered++;
                }
            }
        }
        if (!$includeObservations) {
            foreach ($criteria as $criterion) {
                if ($criterion['type'] === 'text') {
                    unset($answers[$criterion['id']]);
                }
            }
        }
        $result = [
            'answers' => (object) $answers,
            'score' => $row['score'] === null ? null : (float) $row['score'],
            'evaluatedAt' => $row['evaluated_at'] === null
                ? null
                : (string) $row['evaluated_at'],
            'evaluatedBy' => $row['evaluated_by'] === null
                ? null
                : (string) $row['evaluated_by'],
            'evaluatedByName' => $row['evaluator_name'] ?? null,
            'answeredCount' => $answeredCount,
            'criteriaCount' => count($criteria),
            'requiredComplete' => $requiredAnswered === $requiredCount,
        ];
        if ($includeObservations) {
            $result['observation'] = $row['observation'] === null
                ? null
                : (string) $row['observation'];
        }

        return $result;
    }

    /**
     * @param mixed $value
     * @return list<array<string, mixed>>
     */
    private function validateCriteria(mixed $value): array
    {
        if (!is_array($value) || !array_is_list($value) || count($value) < 1 || count($value) > 60) {
            throw new ApiException('La plantilla debe incluir entre 1 y 60 criterios.', 422);
        }
        $criteria = [];
        $ids = [];
        foreach ($value as $position => $item) {
            if (!is_array($item)) {
                throw new ApiException('Un criterio de evaluación no es válido.', 422);
            }
            $this->assertKnownFields(
                $item,
                ['id', 'label', 'type', 'required', 'instructions', 'maxScore', 'options'],
            );
            $id = $item['id'] ?? null;
            if ($id === null || $id === '') {
                $id = Uuid::v4();
            }
            if (!is_string($id)) {
                throw new ApiException('El identificador de un criterio no es válido.', 422);
            }
            $this->assertUuid($id);
            if (isset($ids[$id])) {
                throw new ApiException('Los identificadores de criterios deben ser únicos.', 422);
            }
            $ids[$id] = true;
            $label = $this->requiredText($item['label'] ?? null, 'El nombre del criterio', 200);
            $type = $item['type'] ?? null;
            if (!in_array($type, ['number', 'boolean', 'scale', 'text'], true)) {
                throw new ApiException('El tipo de respuesta de un criterio no es válido.', 422);
            }
            $required = array_key_exists('required', $item)
                ? $this->requiredBoolean($item['required'], 'El indicador obligatorio')
                : true;
            $instructions = $this->optionalText(
                $item['instructions'] ?? null,
                'Las indicaciones',
                1000,
            );
            $criterion = [
                'id' => $id,
                'position' => $position,
                'label' => $label,
                'type' => $type,
                'required' => $required,
                'instructions' => $instructions,
            ];

            if ($type === 'number') {
                $criterion['maxScore'] = $this->positiveNumber(
                    $item['maxScore'] ?? null,
                    'La puntuación máxima',
                );
            } elseif ($type === 'scale') {
                $criterion['options'] = $this->validateScaleOptions($item['options'] ?? null);
            } elseif (array_key_exists('maxScore', $item) || array_key_exists('options', $item)) {
                throw new ApiException(
                    'Solo los criterios numéricos o de escala admiten puntuaciones.',
                    422,
                );
            }
            $criteria[] = $criterion;
        }

        return $criteria;
    }

    /**
     * @return list<array{id: string, label: string, score: ?float}>
     */
    private function validateScaleOptions(mixed $value): array
    {
        if (!is_array($value) || !array_is_list($value) || count($value) < 2 || count($value) > 12) {
            throw new ApiException('Una escala debe tener entre 2 y 12 opciones.', 422);
        }
        $options = [];
        $ids = [];
        $scoreMode = null;
        foreach ($value as $option) {
            if (!is_array($option)) {
                throw new ApiException('Una opción de escala no es válida.', 422);
            }
            $this->assertKnownFields($option, ['id', 'label', 'score']);
            $id = $option['id'] ?? null;
            if ($id === null || $id === '') {
                $id = Uuid::v4();
            }
            if (!is_string($id)) {
                throw new ApiException('El identificador de una opción no es válido.', 422);
            }
            $this->assertUuid($id);
            if (isset($ids[$id])) {
                throw new ApiException('Los identificadores de opciones deben ser únicos.', 422);
            }
            $ids[$id] = true;
            $label = $this->requiredText($option['label'] ?? null, 'El nombre de la opción', 120);
            $score = $option['score'] ?? null;
            if ($score !== null) {
                $score = $this->nonNegativeNumber($score, 'La puntuación de la opción');
            }
            $hasScore = $score !== null;
            if ($scoreMode !== null && $scoreMode !== $hasScore) {
                throw new ApiException(
                    'Todas las opciones de una escala deben tener puntuación o ninguna.',
                    422,
                );
            }
            $scoreMode = $hasScore;
            $options[] = ['id' => $id, 'label' => $label, 'score' => $score];
        }

        return $options;
    }

    /**
     * @param array<string, mixed> $criterion
     */
    private function validateAnswer(array $criterion, mixed $value): int|float|string|bool
    {
        switch ($criterion['type']) {
            case 'number':
                if ((!is_int($value) && !is_float($value)) || !is_finite((float) $value)) {
                    throw new ApiException('La respuesta debe ser un número válido.', 422);
                }
                $number = (float) $value;
                if ($number < 0 || $number > $criterion['maxScore']) {
                    throw new ApiException('La respuesta numérica está fuera del rango permitido.', 422);
                }

                return round($number, 2);

            case 'boolean':
                if (!is_bool($value)) {
                    throw new ApiException('La respuesta debe ser Cumple o No cumple.', 422);
                }

                return $value;

            case 'scale':
                if (!is_string($value)) {
                    throw new ApiException('Selecciona una opción de la escala.', 422);
                }
                foreach ($criterion['options'] as $option) {
                    if ($option['id'] === $value) {
                        return $value;
                    }
                }
                throw new ApiException('La opción seleccionada no pertenece a la escala.', 422);

            case 'text':
                return $this->requiredText($value, 'La respuesta cualitativa', 5000);
        }

        throw new ApiException('El criterio no admite este tipo de respuesta.', 422);
    }

    /**
     * @param list<array<string, mixed>> $criteria
     * @param array<string, mixed> $answers
     */
    private function calculateScore(array $criteria, array $answers): ?float
    {
        $scoringCriteria = [];
        foreach ($criteria as $criterion) {
            if ($criterion['type'] === 'number') {
                $scoringCriteria[] = $criterion;
            } elseif (
                $criterion['type'] === 'scale'
                && $criterion['options'][0]['score'] !== null
            ) {
                $scoringCriteria[] = $criterion;
            }
        }
        if ($scoringCriteria === []) {
            return null;
        }
        $score = 0.0;
        foreach ($scoringCriteria as $criterion) {
            if (!array_key_exists($criterion['id'], $answers)) {
                return null;
            }
            $answer = $answers[$criterion['id']];
            if ($criterion['type'] === 'number') {
                $score += (float) $answer;
                continue;
            }
            $optionScore = null;
            foreach ($criterion['options'] as $option) {
                if ($option['id'] === $answer) {
                    $optionScore = $option['score'];
                    break;
                }
            }
            if ($optionScore === null) {
                return null;
            }
            $score += (float) $optionScore;
        }

        return round($score, 2);
    }

    /**
     * @param list<array<string, mixed>> $criteria
     */
    private function criteriaMaximum(array $criteria): ?float
    {
        $maximum = 0.0;
        $hasScoringCriterion = false;
        foreach ($criteria as $criterion) {
            if ($criterion['type'] === 'number') {
                $maximum += (float) $criterion['maxScore'];
                $hasScoringCriterion = true;
            } elseif (
                $criterion['type'] === 'scale'
                && $criterion['options'][0]['score'] !== null
            ) {
                $maximum += max(array_map(
                    static fn (array $option): float => (float) $option['score'],
                    $criterion['options'],
                ));
                $hasScoringCriterion = true;
            }
        }
        if ($maximum > 999999.99) {
            throw new ApiException('La puntuación máxima total excede el límite permitido.', 422);
        }

        return $hasScoringCriterion ? round($maximum, 2) : null;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatTemplate(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'evaluationTypeId' => (string) $row['evaluation_type_id'],
            'evaluationTypeName' => (string) $row['type_name'],
            'name' => (string) $row['name'],
            'description' => $row['description'] === null ? null : (string) $row['description'],
            'isActive' => (bool) $row['is_active'],
            'versionId' => $row['template_version_id'] === null
                ? null
                : (string) $row['template_version_id'],
            'versionNumber' => $row['version_number'] === null
                ? null
                : (int) $row['version_number'],
            'criteria' => $this->decodeCriteria($row['criteria_json']),
            'maxScore' => $row['max_score'] === null ? null : (float) $row['max_score'],
        ];
    }

    /**
     * @param mixed $value
     * @return list<array<string, mixed>>
     */
    private function decodeCriteria(mixed $value): array
    {
        if (!is_string($value) || $value === '') {
            return [];
        }
        $decoded = json_decode($value, true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($decoded) || !array_is_list($decoded)) {
            throw new \RuntimeException('Stored evaluation criteria are invalid.');
        }

        return $decoded;
    }

    /**
     * @return array<string, mixed>
     */
    private function decodeAnswers(string $value): array
    {
        $decoded = json_decode($value, true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($decoded) || ($decoded !== [] && array_is_list($decoded))) {
            throw new \RuntimeException('Stored evaluation answers are invalid.');
        }

        return $decoded;
    }

    /**
     * @return array{0: string, 1: array<string, mixed>}
     */
    private function applicationConditions(
        string $search,
        string $status,
        ?string $dateFrom,
        ?string $dateTo,
        ?string $typeId,
    ): array {
        $conditions = ['a.archived_at IS NULL'];
        $parameters = [];
        if ($status !== 'all') {
            $conditions[] = 'a.status = :status';
            $parameters['status'] = $status;
        }
        if ($dateFrom !== null) {
            $conditions[] = 'a.application_date >= :date_from';
            $parameters['date_from'] = $dateFrom;
        }
        if ($dateTo !== null) {
            $conditions[] = 'a.application_date <= :date_to';
            $parameters['date_to'] = $dateTo;
        }
        if ($typeId !== null) {
            $conditions[] = 'v.evaluation_type_id_snapshot = :type_id';
            $parameters['type_id'] = $typeId;
        }
        if ($search !== '') {
            $conditions[] = '(a.title LIKE :search_title OR v.template_name_snapshot LIKE :search_template '
                . 'OR v.evaluation_type_name_snapshot LIKE :search_type)';
            $term = '%' . $search . '%';
            $parameters['search_title'] = $term;
            $parameters['search_template'] = $term;
            $parameters['search_type'] = $term;
        }

        return [' WHERE ' . implode(' AND ', $conditions), $parameters];
    }

    private function assertUniqueTypeName(string $name, ?string $exceptId = null): void
    {
        $statement = $this->connection->prepare(
            'SELECT id FROM evaluation_types WHERE name = :name '
            . ($exceptId === null ? '' : 'AND id <> :except_id ')
            . 'LIMIT 1',
        );
        $parameters = ['name' => $name];
        if ($exceptId !== null) {
            $parameters['except_id'] = $exceptId;
        }
        $statement->execute($parameters);
        if ($statement->fetchColumn() !== false) {
            throw new ApiException('Ya existe un tipo de evaluación con ese nombre.', 409);
        }
    }

    /**
     * @param array<string, mixed> $parameters
     */
    private function bindParameters(\PDOStatement $statement, array $parameters): void
    {
        foreach ($parameters as $name => $value) {
            $statement->bindValue(
                ':' . $name,
                $value,
                is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR,
            );
        }
    }

    /**
     * @param mixed $value
     * @return list<string>
     */
    private function participantIds(mixed $value): array
    {
        if (!is_array($value) || !array_is_list($value) || count($value) > 500) {
            throw new ApiException('La lista de participantes no es válida.', 422);
        }
        $ids = [];
        foreach ($value as $id) {
            if (!is_string($id)) {
                throw new ApiException('Un participante seleccionado no es válido.', 422);
            }
            $this->assertUuid($id);
            if (isset($ids[$id])) {
                throw new ApiException('La lista contiene participantes duplicados.', 422);
            }
            $ids[$id] = true;
        }

        return array_keys($ids);
    }

    private function requiredText(mixed $value, string $label, int $maximum): string
    {
        if (!is_string($value)) {
            throw new ApiException($label . ' es obligatorio.', 422);
        }
        $text = trim($value);
        if ($text === '' || $this->textLength($text) > $maximum) {
            throw new ApiException($label . ' no es válido.', 422);
        }

        return $text;
    }

    private function optionalText(mixed $value, string $label, int $maximum): ?string
    {
        if ($value === null) {
            return null;
        }
        if (!is_string($value)) {
            throw new ApiException($label . ' no es válido.', 422);
        }
        $text = trim($value);
        if ($this->textLength($text) > $maximum) {
            throw new ApiException($label . ' excede la longitud permitida.', 422);
        }

        return $text === '' ? null : $text;
    }

    private function requiredBoolean(mixed $value, string $label): bool
    {
        if (!is_bool($value)) {
            throw new ApiException($label . ' no es válido.', 422);
        }

        return $value;
    }

    private function positiveNumber(mixed $value, string $label): float
    {
        $number = $this->nonNegativeNumber($value, $label);
        if ($number <= 0) {
            throw new ApiException($label . ' debe ser mayor que cero.', 422);
        }

        return $number;
    }

    private function nonNegativeNumber(mixed $value, string $label): float
    {
        if ((!is_int($value) && !is_float($value)) || !is_finite((float) $value)) {
            throw new ApiException($label . ' no es válido.', 422);
        }
        $number = (float) $value;
        if ($number < 0 || $number > 999999.99 || round($number, 2) !== $number) {
            throw new ApiException($label . ' no es válido.', 422);
        }

        return $number;
    }

    private function requiredDate(mixed $value, string $label): string
    {
        $date = $this->filterDate(
            is_string($value) ? $value : null,
            $label,
        );
        if ($date === null) {
            throw new ApiException($label . ' es obligatoria.', 422);
        }

        return $date;
    }

    private function filterDate(?string $value, string $label): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        $errors = DateTimeImmutable::getLastErrors();
        if (
            $date === false
            || ($errors !== false && ($errors['warning_count'] > 0 || $errors['error_count'] > 0))
            || $date->format('Y-m-d') !== $value
        ) {
            throw new ApiException($label . ' no es válida.', 422);
        }

        return $value;
    }

    private function assertPagination(int $page, int $perPage): void
    {
        if ($page < 1 || $perPage < 1 || $perPage > 100) {
            throw new ApiException('Los parámetros de paginación no son válidos.', 422);
        }
    }

    private function textLength(string $value): int
    {
        $length = preg_match_all('/./us', $value);

        return $length === false ? PHP_INT_MAX : $length;
    }

    /**
     * @param array<string, mixed> $payload
     * @param list<string> $allowed
     */
    private function assertKnownFields(array $payload, array $allowed): void
    {
        if (array_diff(array_keys($payload), $allowed) !== []) {
            throw new ApiException('La solicitud contiene campos no permitidos.', 422);
        }
    }

    private function assertUuid(string $value): void
    {
        if (!preg_match(
            '/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i',
            $value,
        )) {
            throw new ApiException('El identificador no es válido.', 422);
        }
    }

    private function writeAudit(
        string $actorId,
        string $entityId,
        string $action,
        ?array $before,
        ?array $after,
    ): void {
        $statement = $this->connection->prepare(
            'INSERT INTO audit_log '
            . '(id, actor_user_id, module, action, result, entity_type, entity_id, before_data, after_data) '
            . 'VALUES (:id, :actor_id, :module, :action, \'success\', :entity_type, :entity_id, :before_data, :after_data)',
        );
        $statement->execute([
            'id' => Uuid::v4(),
            'actor_id' => $actorId,
            'module' => 'evaluations',
            'action' => $action,
            'entity_type' => 'evaluation',
            'entity_id' => $entityId,
            'before_data' => $before === null
                ? null
                : json_encode($before, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'after_data' => $after === null
                ? null
                : json_encode($after, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
        ]);
    }

    private function transaction(callable $operation): mixed
    {
        $this->connection->beginTransaction();
        try {
            $result = $operation();
            $this->connection->commit();

            return $result;
        } catch (Throwable $exception) {
            if ($this->connection->inTransaction()) {
                $this->connection->rollBack();
            }
            throw $exception;
        }
    }
}
