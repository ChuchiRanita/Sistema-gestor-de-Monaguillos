<?php

declare(strict_types=1);

namespace App\Infrastructure\Celebrations;

use App\Http\ApiException;
use App\Support\Uuid;
use DateTimeImmutable;
use PDO;
use PDOStatement;
use Throwable;

final class CelebrationAdministration
{
    public function __construct(private readonly PDO $connection)
    {
    }

    /**
     * @return list<array{id: string, name: string, description: ?string, isActive: bool}>
     */
    public function listTypes(): array
    {
        $rows = $this->connection->query(
            'SELECT id, name, description, is_active FROM celebration_types '
            . 'ORDER BY is_active DESC, name ASC, id ASC',
        )->fetchAll();

        return array_map(
            static fn (array $row): array => [
                'id' => (string) $row['id'],
                'name' => (string) $row['name'],
                'description' => $row['description'] === null
                    ? null
                    : (string) $row['description'],
                'isActive' => (bool) $row['is_active'],
            ],
            $rows,
        );
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{id: string, name: string, description: ?string, isActive: bool}
     */
    public function saveType(string $actorId, ?string $typeId, array $payload): array
    {
        if ($typeId !== null) {
            $this->assertUuid($typeId);
        }
        $this->assertKnownFields($payload, ['name', 'description', 'isActive']);
        $name = $this->requiredText($payload['name'] ?? null, 'El nombre', 160);
        $description = $this->optionalText($payload['description'] ?? null, 'La descripción', 2000);
        $isActive = $typeId === null
            ? true
            : $this->requiredBoolean($payload['isActive'] ?? null, 'El estado');
        $id = $typeId ?? Uuid::v4();

        $this->transaction(function () use ($actorId, $id, $typeId, $name, $description, $isActive): void {
            $current = null;
            if ($typeId !== null) {
                $query = $this->connection->prepare(
                    'SELECT name, description, is_active FROM celebration_types WHERE id = :id FOR UPDATE',
                );
                $query->execute(['id' => $typeId]);
                $current = $query->fetch();
                if ($current === false) {
                    throw new ApiException('No se encontró el tipo de celebración.', 404);
                }
            }
            $this->assertUniqueName('celebration_types', $name, $typeId);

            if ($typeId === null) {
                $statement = $this->connection->prepare(
                    'INSERT INTO celebration_types (id, name, description, is_active) '
                    . 'VALUES (:id, :name, :description, 1)',
                );
                $statement->execute([
                    'id' => $id,
                    'name' => $name,
                    'description' => $description,
                ]);
            } else {
                $statement = $this->connection->prepare(
                    'UPDATE celebration_types SET name = :name, description = :description, '
                    . 'is_active = :is_active WHERE id = :id',
                );
                $statement->execute([
                    'id' => $typeId,
                    'name' => $name,
                    'description' => $description,
                    'is_active' => $isActive ? 1 : 0,
                ]);
            }

            $this->writeAudit(
                $actorId,
                $id,
                $typeId === null ? 'celebration_type_created' : 'celebration_type_updated',
                $current === null ? null : [
                    'name' => (string) $current['name'],
                    'isActive' => (bool) $current['is_active'],
                ],
                ['name' => $name, 'isActive' => $isActive],
            );
        });

        return ['id' => $id, 'name' => $name, 'description' => $description, 'isActive' => $isActive];
    }

    /**
     * @return list<array{id: string, name: string, description: ?string, isActive: bool}>
     */
    public function listRoles(): array
    {
        $rows = $this->connection->query(
            'SELECT id, name, description, is_active FROM liturgical_roles '
            . 'ORDER BY is_active DESC, name ASC, id ASC',
        )->fetchAll();

        return array_map(
            static fn (array $row): array => [
                'id' => (string) $row['id'],
                'name' => (string) $row['name'],
                'description' => $row['description'] === null
                    ? null
                    : (string) $row['description'],
                'isActive' => (bool) $row['is_active'],
            ],
            $rows,
        );
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{id: string, name: string, description: ?string, isActive: bool}
     */
    public function saveRole(string $actorId, ?string $roleId, array $payload): array
    {
        if ($roleId !== null) {
            $this->assertUuid($roleId);
        }
        $this->assertKnownFields($payload, ['name', 'description', 'isActive']);
        $name = $this->requiredText($payload['name'] ?? null, 'El nombre', 160);
        $description = $this->optionalText($payload['description'] ?? null, 'La descripción', 2000);
        $isActive = $roleId === null
            ? true
            : $this->requiredBoolean($payload['isActive'] ?? null, 'El estado');
        $id = $roleId ?? Uuid::v4();

        $this->transaction(function () use ($actorId, $id, $roleId, $name, $description, $isActive): void {
            $current = null;
            if ($roleId !== null) {
                $query = $this->connection->prepare(
                    'SELECT name, description, is_active FROM liturgical_roles WHERE id = :id FOR UPDATE',
                );
                $query->execute(['id' => $roleId]);
                $current = $query->fetch();
                if ($current === false) {
                    throw new ApiException('No se encontró el rol litúrgico.', 404);
                }
            }
            $this->assertUniqueName('liturgical_roles', $name, $roleId);

            if ($roleId === null) {
                $statement = $this->connection->prepare(
                    'INSERT INTO liturgical_roles (id, name, description, is_active) '
                    . 'VALUES (:id, :name, :description, 1)',
                );
                $statement->execute([
                    'id' => $id,
                    'name' => $name,
                    'description' => $description,
                ]);
            } else {
                $statement = $this->connection->prepare(
                    'UPDATE liturgical_roles SET name = :name, description = :description, '
                    . 'is_active = :is_active WHERE id = :id',
                );
                $statement->execute([
                    'id' => $id,
                    'name' => $name,
                    'description' => $description,
                    'is_active' => $isActive ? 1 : 0,
                ]);
            }
            $this->writeAudit(
                $actorId,
                $id,
                $roleId === null ? 'liturgical_role_created' : 'liturgical_role_updated',
                $current === null ? null : [
                    'name' => (string) $current['name'],
                    'isActive' => (bool) $current['is_active'],
                ],
                ['name' => $name, 'isActive' => $isActive],
            );
        });

        return ['id' => $id, 'name' => $name, 'description' => $description, 'isActive' => $isActive];
    }

    /**
     * @param array{search: string, status: string, typeId: ?string, dateFrom: ?string, dateTo: ?string, page: int, perPage: int} $filters
     * @return array{items: list<array<string, mixed>>, pagination: array{page: int, perPage: int, total: int, pageCount: int}}
     */
    public function listCelebrations(array $filters): array
    {
        $search = trim($filters['search']);
        if ($this->textLength($search) > 100) {
            throw new ApiException('La búsqueda excede la longitud permitida.', 422);
        }
        $this->assertPagination($filters['page'], $filters['perPage']);
        if (!in_array($filters['status'], ['all', 'scheduled', 'completed', 'cancelled'], true)) {
            throw new ApiException('El filtro de estado no es válido.', 422);
        }
        $typeId = $filters['typeId'];
        if ($typeId !== null) {
            $this->assertUuid($typeId);
        }
        $dateFrom = $this->filterDate($filters['dateFrom'], 'Fecha inicial');
        $dateTo = $this->filterDate($filters['dateTo'], 'Fecha final');
        if ($dateFrom !== null && $dateTo !== null && $dateFrom > $dateTo) {
            throw new ApiException('El periodo de fechas no es válido.', 422);
        }

        $conditions = ['c.archived_at IS NULL'];
        $parameters = [];
        if ($search !== '') {
            $conditions[] = 'c.title LIKE :search';
            $parameters['search'] = '%' . $search . '%';
        }
        if ($filters['status'] !== 'all') {
            $conditions[] = 'c.status = :status';
            $parameters['status'] = $filters['status'];
        }
        if ($typeId !== null) {
            $conditions[] = 'c.celebration_type_id = :type_id';
            $parameters['type_id'] = $typeId;
        }
        if ($dateFrom !== null) {
            $conditions[] = 'c.event_date >= :date_from';
            $parameters['date_from'] = $dateFrom;
        }
        if ($dateTo !== null) {
            $conditions[] = 'c.event_date <= :date_to';
            $parameters['date_to'] = $dateTo;
        }
        $where = ' WHERE ' . implode(' AND ', $conditions);
        $count = $this->connection->prepare(
            'SELECT COUNT(*) FROM celebrations c' . $where,
        );
        $count->execute($parameters);
        $total = (int) $count->fetchColumn();

        $statement = $this->connection->prepare(
            'SELECT c.id, c.celebration_type_id, c.celebration_type_name_snapshot, '
            . 'c.title, c.event_date, c.start_time, c.end_time, c.status, '
            . 'COUNT(DISTINCT req.id) AS role_count, '
            . 'COALESCE((SELECT SUM(req_total.required_count) '
            . 'FROM celebration_role_requirements req_total '
            . 'WHERE req_total.celebration_id = c.id), 0) AS required_positions, '
            . 'COUNT(DISTINCT CASE WHEN a.assignment_type = \'titular\' '
            . 'AND a.active_assignment_key = 1 THEN a.id END) AS assigned_positions '
            . 'FROM celebrations c '
            . 'LEFT JOIN celebration_role_requirements req ON req.celebration_id = c.id '
            . 'LEFT JOIN celebration_assignments a ON a.celebration_id = c.id '
            . 'AND a.archived_at IS NULL AND a.active_assignment_key = 1 '
            . $where
            . ' GROUP BY c.id, c.celebration_type_id, c.celebration_type_name_snapshot, '
            . 'c.title, c.event_date, c.start_time, c.end_time, c.status '
            . 'ORDER BY c.event_date DESC, c.start_time DESC, c.id DESC '
            . 'LIMIT :limit OFFSET :offset',
        );
        $this->bindParameters($statement, $parameters);
        $statement->bindValue(':limit', $filters['perPage'], PDO::PARAM_INT);
        $statement->bindValue(':offset', ($filters['page'] - 1) * $filters['perPage'], PDO::PARAM_INT);
        $statement->execute();

        $items = [];
        foreach ($statement->fetchAll() as $row) {
            $items[] = [
                'id' => (string) $row['id'],
                'celebrationTypeId' => (string) $row['celebration_type_id'],
                'typeName' => (string) $row['celebration_type_name_snapshot'],
                'title' => (string) $row['title'],
                'eventDate' => (string) $row['event_date'],
                'startTime' => substr((string) $row['start_time'], 0, 5),
                'endTime' => $row['end_time'] === null ? null : substr((string) $row['end_time'], 0, 5),
                'status' => (string) $row['status'],
                'roleCount' => (int) $row['role_count'],
                'requiredPositions' => (int) $row['required_positions'],
                'assignedPositions' => (int) $row['assigned_positions'],
                'vacantPositions' => max(
                    0,
                    (int) $row['required_positions'] - (int) $row['assigned_positions'],
                ),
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
     * @return array{id: string}
     */
    public function createCelebration(string $actorId, array $payload): array
    {
        $this->assertKnownFields(
            $payload,
            ['celebrationTypeId', 'title', 'eventDate', 'startTime', 'endTime', 'notes', 'requirements'],
        );
        $typeId = $this->requiredUuid($payload['celebrationTypeId'] ?? null, 'El tipo');
        $title = $this->requiredText($payload['title'] ?? null, 'El nombre de la celebración', 200);
        $eventDate = $this->requiredDate($payload['eventDate'] ?? null, 'La fecha');
        $startTime = $this->requiredTime($payload['startTime'] ?? null, 'La hora de inicio');
        $endTime = $this->optionalTime($payload['endTime'] ?? null, 'La hora de finalización');
        $this->assertTimeOrder($startTime, $endTime);
        $notes = $this->optionalText($payload['notes'] ?? null, 'Las observaciones', 4000);
        $requirements = $this->validateRequirements($payload['requirements'] ?? []);
        $id = Uuid::v4();

        $this->transaction(function () use (
            $actorId,
            $id,
            $typeId,
            $title,
            $eventDate,
            $startTime,
            $endTime,
            $notes,
            $requirements,
        ): void {
            $type = $this->activeType($typeId);
            $insert = $this->connection->prepare(
                'INSERT INTO celebrations '
                . '(id, celebration_type_id, celebration_type_name_snapshot, title, event_date, '
                . 'start_time, end_time, notes, status, created_by, updated_by) '
                . 'VALUES (:id, :type_id, :type_name, :title, :event_date, :start_time, '
                . ':end_time, :notes, \'scheduled\', :created_by, :updated_by)',
            );
            $insert->execute([
                'id' => $id,
                'type_id' => $typeId,
                'type_name' => $type['name'],
                'title' => $title,
                'event_date' => $eventDate,
                'start_time' => $startTime,
                'end_time' => $endTime,
                'notes' => $notes,
                'created_by' => $actorId,
                'updated_by' => $actorId,
            ]);
            $this->replaceRequirements($id, $requirements);
            $this->writeAudit($actorId, $id, 'celebration_created', null, [
                'typeId' => $typeId,
                'title' => $title,
                'eventDate' => $eventDate,
                'requirementCount' => count($requirements),
            ]);
        });

        return ['id' => $id];
    }

    /**
     * @return array<string, mixed>
     */
    public function showCelebration(string $celebrationId): array
    {
        $this->assertUuid($celebrationId);
        $query = $this->connection->prepare(
            'SELECT c.id, c.celebration_type_id, c.celebration_type_name_snapshot, c.title, '
            . 'c.event_date, c.start_time, c.end_time, c.notes, c.status, c.version, '
            . 'c.created_at, c.updated_at, c.created_by, c.updated_by, c.canceled_by, '
            . 'creator.username AS created_by_name, updater.username AS updated_by_name '
            . 'FROM celebrations c '
            . 'LEFT JOIN users creator ON creator.id = c.created_by '
            . 'LEFT JOIN users updater ON updater.id = c.updated_by '
            . 'WHERE c.id = :id AND c.archived_at IS NULL',
        );
        $query->execute(['id' => $celebrationId]);
        $row = $query->fetch();
        if ($row === false) {
            throw new ApiException('No se encontró la celebración.', 404);
        }

        $requirementsQuery = $this->connection->prepare(
            'SELECT req.id, req.liturgical_role_id, req.role_name_snapshot, req.required_count '
            . 'FROM celebration_role_requirements req WHERE req.celebration_id = :id '
            . 'ORDER BY req.role_name_snapshot ASC, req.id ASC',
        );
        $requirementsQuery->execute(['id' => $celebrationId]);
        $assignmentsQuery = $this->connection->prepare(
            'SELECT a.id, a.liturgical_role_id, a.position_number, a.assignment_type, '
            . 'a.monaguillo_id, a.monaguillo_name_snapshot, a.role_name_snapshot, a.notes, '
            . 'a.created_at, a.updated_at, a.assigned_by, a.updated_by, '
            . 'assigner.username AS assigned_by_name, updater.username AS updated_by_name '
            . 'FROM celebration_assignments a '
            . 'LEFT JOIN users assigner ON assigner.id = a.assigned_by '
            . 'LEFT JOIN users updater ON updater.id = a.updated_by '
            . 'WHERE a.celebration_id = :id AND a.archived_at IS NULL '
            . 'AND a.active_assignment_key = 1 '
            . 'ORDER BY a.role_name_snapshot ASC, a.position_number ASC, '
            . 'FIELD(a.assignment_type, \'titular\', \'suplente\'), a.id ASC',
        );
        $assignmentsQuery->execute(['id' => $celebrationId]);
        $assignmentsBySlot = [];
        foreach ($assignmentsQuery->fetchAll() as $assignment) {
            $key = (string) $assignment['liturgical_role_id'] . ':' . (int) $assignment['position_number'];
            $assignmentsBySlot[$key][] = $this->formatAssignment($assignment);
        }

        $requirements = [];
        foreach ($requirementsQuery->fetchAll() as $requirement) {
            $requiredCount = (int) $requirement['required_count'];
            $positions = [];
            $assignedCount = 0;
            for ($position = 1; $position <= $requiredCount; $position++) {
                $key = (string) $requirement['liturgical_role_id'] . ':' . $position;
                $assignments = $assignmentsBySlot[$key] ?? [];
                $titular = null;
                $substitute = null;
                foreach ($assignments as $assignment) {
                    if ($assignment['assignmentType'] === 'titular') {
                        $titular = $assignment;
                    } else {
                        $substitute = $assignment;
                    }
                }
                if ($titular !== null) {
                    $assignedCount++;
                }
                $positions[] = [
                    'positionNumber' => $position,
                    'titular' => $titular,
                    'substitute' => $substitute,
                    'isVacant' => $titular === null,
                ];
            }
            $requirements[] = [
                'id' => (string) $requirement['id'],
                'roleId' => (string) $requirement['liturgical_role_id'],
                'roleName' => (string) $requirement['role_name_snapshot'],
                'requiredCount' => $requiredCount,
                'assignedCount' => $assignedCount,
                'vacantCount' => $requiredCount - $assignedCount,
                'positions' => $positions,
            ];
        }

        return [
            'id' => (string) $row['id'],
            'celebrationTypeId' => (string) $row['celebration_type_id'],
            'typeName' => (string) $row['celebration_type_name_snapshot'],
            'title' => (string) $row['title'],
            'eventDate' => (string) $row['event_date'],
            'startTime' => substr((string) $row['start_time'], 0, 5),
            'endTime' => $row['end_time'] === null ? null : substr((string) $row['end_time'], 0, 5),
            'notes' => $row['notes'] === null ? null : (string) $row['notes'],
            'status' => (string) $row['status'],
            'version' => (int) $row['version'],
            'createdAt' => (string) $row['created_at'],
            'updatedAt' => (string) $row['updated_at'],
            'createdByName' => $row['created_by_name'] === null ? null : (string) $row['created_by_name'],
            'updatedByName' => $row['updated_by_name'] === null ? null : (string) $row['updated_by_name'],
            'requirements' => $requirements,
            'requiredPositions' => array_sum(array_column($requirements, 'requiredCount')),
            'assignedPositions' => array_sum(array_column($requirements, 'assignedCount')),
            'vacantPositions' => array_sum(array_column($requirements, 'vacantCount')),
        ];
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function updateCelebration(string $actorId, string $celebrationId, array $payload): void
    {
        $this->assertUuid($celebrationId);
        $this->assertKnownFields(
            $payload,
            ['celebrationTypeId', 'title', 'eventDate', 'startTime', 'endTime', 'notes'],
        );
        if ($payload === []) {
            throw new ApiException('Indica los cambios de la celebración.', 422);
        }
        $this->transaction(function () use ($actorId, $celebrationId, $payload): void {
            $current = $this->lockScheduledCelebration($celebrationId);
            $typeId = array_key_exists('celebrationTypeId', $payload)
                ? $this->requiredUuid($payload['celebrationTypeId'], 'El tipo')
                : (string) $current['celebration_type_id'];
            $typeName = (string) $current['celebration_type_name_snapshot'];
            if ($typeId !== (string) $current['celebration_type_id']) {
                $typeName = $this->activeType($typeId)['name'];
            }
            $title = array_key_exists('title', $payload)
                ? $this->requiredText($payload['title'], 'El nombre de la celebración', 200)
                : (string) $current['title'];
            $eventDate = array_key_exists('eventDate', $payload)
                ? $this->requiredDate($payload['eventDate'], 'La fecha')
                : (string) $current['event_date'];
            $startTime = array_key_exists('startTime', $payload)
                ? $this->requiredTime($payload['startTime'], 'La hora de inicio')
                : (string) $current['start_time'];
            $endTime = array_key_exists('endTime', $payload)
                ? $this->optionalTime($payload['endTime'], 'La hora de finalización')
                : ($current['end_time'] === null ? null : (string) $current['end_time']);
            $this->assertTimeOrder($startTime, $endTime);
            $notes = array_key_exists('notes', $payload)
                ? $this->optionalText($payload['notes'], 'Las observaciones', 4000)
                : ($current['notes'] === null ? null : (string) $current['notes']);

            $update = $this->connection->prepare(
                'UPDATE celebrations SET celebration_type_id = :type_id, '
                . 'celebration_type_name_snapshot = :type_name, title = :title, event_date = :event_date, '
                . 'start_time = :start_time, end_time = :end_time, notes = :notes, '
                . 'updated_by = :actor_id, version = version + 1 WHERE id = :id',
            );
            $update->execute([
                'type_id' => $typeId,
                'type_name' => $typeName,
                'title' => $title,
                'event_date' => $eventDate,
                'start_time' => $startTime,
                'end_time' => $endTime,
                'notes' => $notes,
                'actor_id' => $actorId,
                'id' => $celebrationId,
            ]);
            $this->writeAudit(
                $actorId,
                $celebrationId,
                'celebration_updated',
                [
                    'title' => (string) $current['title'],
                    'eventDate' => (string) $current['event_date'],
                    'status' => (string) $current['status'],
                ],
                ['title' => $title, 'eventDate' => $eventDate],
            );
        });
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function setStatus(string $actorId, string $celebrationId, array $payload): void
    {
        $this->assertUuid($celebrationId);
        $this->assertKnownFields($payload, ['status']);
        $status = $payload['status'] ?? null;
        if (!is_string($status) || !in_array($status, ['scheduled', 'completed', 'cancelled'], true)) {
            throw new ApiException('El estado de la celebración no es válido.', 422);
        }

        $this->transaction(function () use ($actorId, $celebrationId, $status): void {
            $query = $this->connection->prepare(
                'SELECT status FROM celebrations WHERE id = :id AND archived_at IS NULL FOR UPDATE',
            );
            $query->execute(['id' => $celebrationId]);
            $current = $query->fetch();
            if ($current === false) {
                throw new ApiException('No se encontró la celebración.', 404);
            }
            $previous = (string) $current['status'];
            $update = $this->connection->prepare(
                'UPDATE celebrations SET status = :status, updated_by = :actor_id, '
                . 'canceled_by = :canceled_by, version = version + 1 WHERE id = :id',
            );
            $update->execute([
                'status' => $status,
                'actor_id' => $actorId,
                'canceled_by' => $status === 'cancelled' ? $actorId : null,
                'id' => $celebrationId,
            ]);
            $this->writeAudit(
                $actorId,
                $celebrationId,
                $status === 'cancelled' ? 'celebration_cancelled' : 'celebration_status_changed',
                ['status' => $previous],
                ['status' => $status],
            );
        });
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function setRequirements(string $actorId, string $celebrationId, array $payload): void
    {
        $this->assertUuid($celebrationId);
        $this->assertKnownFields($payload, ['requirements']);
        $requirements = $this->validateRequirements($payload['requirements'] ?? null);
        $this->transaction(function () use ($actorId, $celebrationId, $requirements): void {
            $this->lockScheduledCelebration($celebrationId);
            $currentQuery = $this->connection->prepare(
                'SELECT id, liturgical_role_id, role_name_snapshot, required_count '
                . 'FROM celebration_role_requirements WHERE celebration_id = :id FOR UPDATE',
            );
            $currentQuery->execute(['id' => $celebrationId]);
            $currentRows = $currentQuery->fetchAll();
            $currentByRole = [];
            foreach ($currentRows as $row) {
                $currentByRole[(string) $row['liturgical_role_id']] = $row;
            }
            $requestedIds = array_column($requirements, 'roleId');

            foreach ($currentByRole as $roleId => $row) {
                if (!in_array($roleId, $requestedIds, true)) {
                    $activeAssignments = $this->countActiveAssignments($celebrationId, $roleId);
                    if ($activeAssignments > 0) {
                        throw new ApiException(
                            'Retira las asignaciones activas antes de quitar un rol de esta celebración.',
                            409,
                        );
                    }
                    $delete = $this->connection->prepare(
                        'DELETE FROM celebration_role_requirements WHERE id = :id',
                    );
                    $delete->execute(['id' => $row['id']]);
                    continue;
                }
            }

            foreach ($requirements as $requirement) {
                $roleId = $requirement['roleId'];
                if (isset($currentByRole[$roleId])) {
                    $highestPosition = $this->highestAssignedPosition($celebrationId, $roleId);
                    if ($requirement['requiredCount'] < $highestPosition) {
                        throw new ApiException(
                            'No puedes reducir los puestos por debajo de una asignación activa.',
                            409,
                        );
                    }
                    $update = $this->connection->prepare(
                        'UPDATE celebration_role_requirements SET required_count = :required_count '
                        . 'WHERE id = :id',
                    );
                    $update->execute([
                        'required_count' => $requirement['requiredCount'],
                        'id' => $currentByRole[$roleId]['id'],
                    ]);
                    continue;
                }

                $role = $this->activeRole($roleId);
                $insert = $this->connection->prepare(
                    'INSERT INTO celebration_role_requirements '
                    . '(id, celebration_id, liturgical_role_id, role_name_snapshot, required_count) '
                    . 'VALUES (:id, :celebration_id, :role_id, :role_name, :required_count)',
                );
                $insert->execute([
                    'id' => Uuid::v4(),
                    'celebration_id' => $celebrationId,
                    'role_id' => $roleId,
                    'role_name' => $role['name'],
                    'required_count' => $requirement['requiredCount'],
                ]);
            }
            $this->touchCelebration($actorId, $celebrationId);
            $this->writeAudit(
                $actorId,
                $celebrationId,
                'celebration_requirements_updated',
                ['roleCount' => count($currentRows)],
                ['roleCount' => count($requirements)],
            );
        });
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function createAssignment(
        string $actorId,
        string $celebrationId,
        array $payload,
        bool $allowConflicts,
    ): string {
        $this->assertUuid($celebrationId);
        $this->assertKnownFields(
            $payload,
            ['roleId', 'positionNumber', 'assignmentType', 'monaguilloId', 'notes'],
        );
        $roleId = $this->requiredUuid($payload['roleId'] ?? null, 'El rol');
        $monaguilloId = $this->requiredUuid($payload['monaguilloId'] ?? null, 'El monaguillo');
        $position = $payload['positionNumber'] ?? null;
        if (!is_int($position) || $position < 1 || $position > 50) {
            throw new ApiException('El número de puesto no es válido.', 422);
        }
        $assignmentType = $payload['assignmentType'] ?? null;
        if (!is_string($assignmentType) || !in_array($assignmentType, ['titular', 'suplente'], true)) {
            throw new ApiException('Selecciona titular o suplente.', 422);
        }
        $notes = $this->optionalText($payload['notes'] ?? null, 'Las observaciones', 2000);
        $assignmentId = Uuid::v4();

        $this->transaction(function () use (
            $actorId,
            $celebrationId,
            $roleId,
            $monaguilloId,
            $position,
            $assignmentType,
            $notes,
            $assignmentId,
            $allowConflicts,
        ): void {
            $this->lockScheduledCelebration($celebrationId);
            $requirement = $this->connection->prepare(
                'SELECT role_name_snapshot, required_count FROM celebration_role_requirements '
                . 'WHERE celebration_id = :celebration_id AND liturgical_role_id = :role_id FOR UPDATE',
            );
            $requirement->execute([
                'celebration_id' => $celebrationId,
                'role_id' => $roleId,
            ]);
            $role = $requirement->fetch();
            if ($role === false) {
                throw new ApiException('Este rol no tiene puestos definidos para la celebración.', 422);
            }
            if ($position > (int) $role['required_count']) {
                throw new ApiException('El puesto seleccionado no está requerido en esta celebración.', 422);
            }

            $slot = $this->connection->prepare(
                'SELECT 1 FROM celebration_assignments WHERE celebration_id = :celebration_id '
                . 'AND liturgical_role_id = :role_id AND position_number = :position '
                . 'AND assignment_type = :assignment_type AND active_assignment_key = 1 '
                . 'AND archived_at IS NULL LIMIT 1',
            );
            $slot->execute([
                'celebration_id' => $celebrationId,
                'role_id' => $roleId,
                'position' => $position,
                'assignment_type' => $assignmentType,
            ]);
            if ($slot->fetchColumn() !== false) {
                throw new ApiException('Ese puesto ya tiene una asignación. Retírala antes de sustituirla.', 409);
            }

            $memberQuery = $this->connection->prepare(
                'SELECT full_name FROM monaguillos WHERE id = :id AND status = \'active\' FOR UPDATE',
            );
            $memberQuery->execute(['id' => $monaguilloId]);
            $memberName = $memberQuery->fetchColumn();
            if (!is_string($memberName)) {
                throw new ApiException('Solo se pueden asignar monaguillos activos.', 422);
            }

            $samePosition = $this->connection->prepare(
                'SELECT 1 FROM celebration_assignments WHERE celebration_id = :celebration_id '
                . 'AND monaguillo_id = :monaguillo_id AND liturgical_role_id = :role_id '
                . 'AND position_number = :position AND archived_at IS NULL '
                . 'AND active_assignment_key = 1 LIMIT 1',
            );
            $samePosition->execute([
                'celebration_id' => $celebrationId,
                'monaguillo_id' => $monaguilloId,
                'role_id' => $roleId,
                'position' => $position,
            ]);
            if ($samePosition->fetchColumn() !== false) {
                throw new ApiException(
                    'Un monaguillo no puede ser titular y suplente del mismo puesto.',
                    409,
                );
            }

            $conflicts = $this->connection->prepare(
                'SELECT DISTINCT role_name_snapshot FROM celebration_assignments '
                . 'WHERE celebration_id = :celebration_id AND monaguillo_id = :monaguillo_id '
                . 'AND archived_at IS NULL '
                . 'AND active_assignment_key = 1 ORDER BY role_name_snapshot',
            );
            $conflicts->execute([
                'celebration_id' => $celebrationId,
                'monaguillo_id' => $monaguilloId,
            ]);
            $conflictingRoles = array_map('strval', $conflicts->fetchAll(PDO::FETCH_COLUMN));
            if ($conflictingRoles !== [] && !$allowConflicts) {
                throw new ApiException(
                    'Este monaguillo ya está asignado a otro puesto de esta celebración. '
                    . 'Confirma la asignación adicional.',
                    409,
                );
            }

            $insert = $this->connection->prepare(
                'INSERT INTO celebration_assignments '
                . '(id, celebration_id, monaguillo_id, liturgical_role_id, position_number, '
                . 'assignment_type, active_assignment_key, role_name_snapshot, monaguillo_name_snapshot, '
                . 'notes, assigned_by, updated_by) '
                . 'VALUES (:id, :celebration_id, :monaguillo_id, :role_id, :position, '
                . ':assignment_type, 1, :role_name, :monaguillo_name, :notes, :assigned_by, :updated_by)',
            );
            $insert->execute([
                'id' => $assignmentId,
                'celebration_id' => $celebrationId,
                'monaguillo_id' => $monaguilloId,
                'role_id' => $roleId,
                'position' => $position,
                'assignment_type' => $assignmentType,
                'role_name' => (string) $role['role_name_snapshot'],
                'monaguillo_name' => $memberName,
                'notes' => $notes,
                'assigned_by' => $actorId,
                'updated_by' => $actorId,
            ]);
            $this->touchCelebration($actorId, $celebrationId);
            $this->writeAudit(
                $actorId,
                $celebrationId,
                'celebration_assignment_created',
                null,
                [
                    'assignmentId' => $assignmentId,
                    'roleId' => $roleId,
                    'positionNumber' => $position,
                    'assignmentType' => $assignmentType,
                    'conflictConfirmed' => $conflictingRoles !== [],
                ],
            );
        });

        return $assignmentId;
    }

    public function removeAssignment(string $actorId, string $celebrationId, string $assignmentId): void
    {
        $this->assertUuid($celebrationId);
        $this->assertUuid($assignmentId);
        $this->transaction(function () use ($actorId, $celebrationId, $assignmentId): void {
            $this->lockScheduledCelebration($celebrationId);
            $query = $this->connection->prepare(
                'SELECT id, liturgical_role_id, position_number, assignment_type '
                . 'FROM celebration_assignments WHERE id = :id AND celebration_id = :celebration_id '
                . 'AND archived_at IS NULL AND active_assignment_key = 1 FOR UPDATE',
            );
            $query->execute(['id' => $assignmentId, 'celebration_id' => $celebrationId]);
            $assignment = $query->fetch();
            if ($assignment === false) {
                throw new ApiException('No se encontró la asignación activa.', 404);
            }
            $update = $this->connection->prepare(
                'UPDATE celebration_assignments SET active_assignment_key = NULL, '
                . 'archived_at = UTC_TIMESTAMP(), updated_by = :actor_id, version = version + 1 '
                . 'WHERE id = :id',
            );
            $update->execute(['actor_id' => $actorId, 'id' => $assignmentId]);
            $this->touchCelebration($actorId, $celebrationId);
            $this->writeAudit(
                $actorId,
                $celebrationId,
                'celebration_assignment_removed',
                [
                    'assignmentId' => $assignmentId,
                    'roleId' => (string) $assignment['liturgical_role_id'],
                    'positionNumber' => (int) $assignment['position_number'],
                    'assignmentType' => (string) $assignment['assignment_type'],
                ],
                null,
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
            throw new ApiException('La búsqueda excede la longitud permitida.', 422);
        }
        $statement = $this->connection->prepare(
            'SELECT id, full_name FROM monaguillos WHERE status = \'active\' '
            . 'AND (:search = \'\' OR full_name LIKE :pattern) '
            . 'ORDER BY full_name ASC, id ASC LIMIT 100',
        );
        $statement->execute([
            'search' => $search,
            'pattern' => '%' . $search . '%',
        ]);

        return array_map(
            static fn (array $row): array => [
                'id' => (string) $row['id'],
                'fullName' => (string) $row['full_name'],
            ],
            $statement->fetchAll(),
        );
    }

    /**
     * @param array{dateFrom: ?string, dateTo: ?string, typeId: ?string, page: int, perPage: int} $filters
     * @return array{items: list<array<string, mixed>>, pagination: array{page: int, perPage: int, total: int, pageCount: int}}
     */
    public function history(string $monaguilloId, array $filters): array
    {
        $this->assertUuid($monaguilloId);
        $this->assertPagination($filters['page'], $filters['perPage']);
        $dateFrom = $this->filterDate($filters['dateFrom'], 'Fecha inicial');
        $dateTo = $this->filterDate($filters['dateTo'], 'Fecha final');
        if ($dateFrom !== null && $dateTo !== null && $dateFrom > $dateTo) {
            throw new ApiException('El periodo de fechas no es válido.', 422);
        }
        $typeId = $filters['typeId'];
        if ($typeId !== null) {
            $this->assertUuid($typeId);
        }
        $conditions = [
            'a.monaguillo_id = :monaguillo_id',
            'a.archived_at IS NULL',
            'a.active_assignment_key = 1',
            'c.archived_at IS NULL',
        ];
        $parameters = ['monaguillo_id' => $monaguilloId];
        if ($dateFrom !== null) {
            $conditions[] = 'c.event_date >= :date_from';
            $parameters['date_from'] = $dateFrom;
        }
        if ($dateTo !== null) {
            $conditions[] = 'c.event_date <= :date_to';
            $parameters['date_to'] = $dateTo;
        }
        if ($typeId !== null) {
            $conditions[] = 'c.celebration_type_id = :type_id';
            $parameters['type_id'] = $typeId;
        }
        $where = ' WHERE ' . implode(' AND ', $conditions);
        $count = $this->connection->prepare(
            'SELECT COUNT(*) FROM celebration_assignments a '
            . 'JOIN celebrations c ON c.id = a.celebration_id' . $where,
        );
        $count->execute($parameters);
        $total = (int) $count->fetchColumn();
        $statement = $this->connection->prepare(
            'SELECT c.id AS celebration_id, c.event_date, c.title, c.status, '
            . 'c.celebration_type_name_snapshot, a.role_name_snapshot, a.assignment_type, '
            . 'a.position_number '
            . 'FROM celebration_assignments a '
            . 'JOIN celebrations c ON c.id = a.celebration_id'
            . $where
            . ' ORDER BY c.event_date DESC, c.start_time DESC, a.role_name_snapshot ASC '
            . 'LIMIT :limit OFFSET :offset',
        );
        $this->bindParameters($statement, $parameters);
        $statement->bindValue(':limit', $filters['perPage'], PDO::PARAM_INT);
        $statement->bindValue(':offset', ($filters['page'] - 1) * $filters['perPage'], PDO::PARAM_INT);
        $statement->execute();
        $items = [];
        foreach ($statement->fetchAll() as $row) {
            $items[] = [
                'celebrationId' => (string) $row['celebration_id'],
                'eventDate' => (string) $row['event_date'],
                'title' => (string) $row['title'],
                'typeName' => (string) $row['celebration_type_name_snapshot'],
                'roleName' => (string) $row['role_name_snapshot'],
                'assignmentType' => (string) $row['assignment_type'],
                'positionNumber' => (int) $row['position_number'],
                'status' => (string) $row['status'],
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
     * @return array<string, mixed>
     */
    private function formatAssignment(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'monaguilloId' => (string) $row['monaguillo_id'],
            'monaguilloName' => (string) $row['monaguillo_name_snapshot'],
            'roleName' => (string) $row['role_name_snapshot'],
            'positionNumber' => (int) $row['position_number'],
            'assignmentType' => (string) $row['assignment_type'],
            'notes' => $row['notes'] === null ? null : (string) $row['notes'],
            'assignedAt' => (string) $row['created_at'],
            'updatedAt' => (string) $row['updated_at'],
            'assignedByName' => $row['assigned_by_name'] === null
                ? null
                : (string) $row['assigned_by_name'],
            'updatedByName' => $row['updated_by_name'] === null
                ? null
                : (string) $row['updated_by_name'],
        ];
    }

    /**
     * @return array{id: string, name: string}
     */
    private function activeType(string $typeId): array
    {
        $query = $this->connection->prepare(
            'SELECT id, name FROM celebration_types WHERE id = :id AND is_active = 1',
        );
        $query->execute(['id' => $typeId]);
        $row = $query->fetch();
        if ($row === false) {
            throw new ApiException('El tipo de celebración no está activo.', 422);
        }

        return ['id' => (string) $row['id'], 'name' => (string) $row['name']];
    }

    /**
     * @return array{id: string, name: string}
     */
    private function activeRole(string $roleId): array
    {
        $query = $this->connection->prepare(
            'SELECT id, name FROM liturgical_roles WHERE id = :id AND is_active = 1',
        );
        $query->execute(['id' => $roleId]);
        $row = $query->fetch();
        if ($row === false) {
            throw new ApiException('El rol litúrgico no está activo.', 422);
        }

        return ['id' => (string) $row['id'], 'name' => (string) $row['name']];
    }

    /**
     * @param list<array{roleId: string, requiredCount: int}> $requirements
     */
    private function replaceRequirements(string $celebrationId, array $requirements): void
    {
        foreach ($requirements as $requirement) {
            $role = $this->activeRole($requirement['roleId']);
            $statement = $this->connection->prepare(
                'INSERT INTO celebration_role_requirements '
                . '(id, celebration_id, liturgical_role_id, role_name_snapshot, required_count) '
                . 'VALUES (:id, :celebration_id, :role_id, :role_name, :required_count)',
            );
            $statement->execute([
                'id' => Uuid::v4(),
                'celebration_id' => $celebrationId,
                'role_id' => $requirement['roleId'],
                'role_name' => $role['name'],
                'required_count' => $requirement['requiredCount'],
            ]);
        }
    }

    /**
     * @return list<array{roleId: string, requiredCount: int}>
     */
    private function validateRequirements(mixed $value): array
    {
        if (!is_array($value) || !array_is_list($value) || count($value) > 30) {
            throw new ApiException('La lista de roles requeridos no es válida.', 422);
        }
        $requirements = [];
        $ids = [];
        foreach ($value as $item) {
            if (!is_array($item) || array_is_list($item)) {
                throw new ApiException('Un puesto requerido no es válido.', 422);
            }
            $this->assertKnownFields($item, ['roleId', 'requiredCount']);
            $roleId = $this->requiredUuid($item['roleId'] ?? null, 'El rol');
            $count = $item['requiredCount'] ?? null;
            if (!is_int($count) || $count < 1 || $count > 50) {
                throw new ApiException('Cada rol debe requerir entre 1 y 50 personas.', 422);
            }
            if (isset($ids[$roleId])) {
                throw new ApiException('La lista contiene roles duplicados.', 422);
            }
            $ids[$roleId] = true;
            $requirements[] = ['roleId' => $roleId, 'requiredCount' => $count];
        }

        return $requirements;
    }

    private function lockScheduledCelebration(string $celebrationId): array
    {
        $query = $this->connection->prepare(
            'SELECT id, celebration_type_id, celebration_type_name_snapshot, title, event_date, '
            . 'start_time, end_time, notes, status FROM celebrations '
            . 'WHERE id = :id AND archived_at IS NULL FOR UPDATE',
        );
        $query->execute(['id' => $celebrationId]);
        $row = $query->fetch();
        if ($row === false) {
            throw new ApiException('No se encontró la celebración.', 404);
        }
        if ((string) $row['status'] !== 'scheduled') {
            throw new ApiException('Solo se pueden modificar asignaciones de celebraciones programadas.', 409);
        }

        return $row;
    }

    private function countActiveAssignments(string $celebrationId, string $roleId): int
    {
        $query = $this->connection->prepare(
            'SELECT COUNT(*) FROM celebration_assignments WHERE celebration_id = :celebration_id '
            . 'AND liturgical_role_id = :role_id AND archived_at IS NULL AND active_assignment_key = 1',
        );
        $query->execute(['celebration_id' => $celebrationId, 'role_id' => $roleId]);

        return (int) $query->fetchColumn();
    }

    private function highestAssignedPosition(string $celebrationId, string $roleId): int
    {
        $query = $this->connection->prepare(
            'SELECT COALESCE(MAX(position_number), 0) FROM celebration_assignments '
            . 'WHERE celebration_id = :celebration_id AND liturgical_role_id = :role_id '
            . 'AND archived_at IS NULL AND active_assignment_key = 1',
        );
        $query->execute(['celebration_id' => $celebrationId, 'role_id' => $roleId]);

        return (int) $query->fetchColumn();
    }

    private function touchCelebration(string $actorId, string $celebrationId): void
    {
        $update = $this->connection->prepare(
            'UPDATE celebrations SET updated_by = :actor_id, version = version + 1 WHERE id = :id',
        );
        $update->execute(['actor_id' => $actorId, 'id' => $celebrationId]);
    }

    private function assertUniqueName(string $table, string $name, ?string $exceptId): void
    {
        if (!in_array($table, ['celebration_types', 'liturgical_roles'], true)) {
            throw new \LogicException('Unsupported celebration catalog table.');
        }
        $sql = 'SELECT 1 FROM ' . $table . ' WHERE name = :name';
        $parameters = ['name' => $name];
        if ($exceptId !== null) {
            $sql .= ' AND id <> :id';
            $parameters['id'] = $exceptId;
        }
        $sql .= ' LIMIT 1';
        $query = $this->connection->prepare($sql);
        $query->execute($parameters);
        if ($query->fetchColumn() !== false) {
            throw new ApiException('Ya existe un elemento con ese nombre.', 409);
        }
    }

    private function requiredUuid(mixed $value, string $label): string
    {
        if (!is_string($value)) {
            throw new ApiException($label . ' no es válido.', 422);
        }
        $this->assertUuid($value);

        return $value;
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

    private function requiredDate(mixed $value, string $label): string
    {
        $date = $this->filterDate(is_string($value) ? $value : null, $label);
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

    private function requiredTime(mixed $value, string $label): string
    {
        if (!is_string($value) || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/', $value)) {
            throw new ApiException($label . ' no es válida.', 422);
        }

        return strlen($value) === 5 ? $value . ':00' : $value;
    }

    private function optionalTime(mixed $value, string $label): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return $this->requiredTime($value, $label);
    }

    private function assertTimeOrder(string $startTime, ?string $endTime): void
    {
        if ($endTime !== null && $endTime <= $startTime) {
            throw new ApiException('La hora de finalización debe ser posterior al inicio.', 422);
        }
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

    private function bindParameters(PDOStatement $statement, array $parameters): void
    {
        foreach ($parameters as $name => $value) {
            $statement->bindValue(
                ':' . $name,
                $value,
                $value === null ? PDO::PARAM_NULL : PDO::PARAM_STR,
            );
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
            . 'VALUES (:id, :actor_id, :module, :action, \'success\', \'celebration\', :entity_id, :before_data, :after_data)',
        );
        $statement->execute([
            'id' => Uuid::v4(),
            'actor_id' => $actorId,
            'module' => 'celebrations',
            'action' => $action,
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
