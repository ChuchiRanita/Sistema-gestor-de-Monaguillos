<?php

declare(strict_types=1);

namespace App\Infrastructure\Attendance;

use App\Http\ApiException;
use App\Support\Uuid;
use DateTimeImmutable;
use PDO;
use PDOException;
use Throwable;

final class AttendanceAdministration
{
    private const STATUSES = ['pending', 'present', 'absent', 'justified'];

    public function __construct(private readonly PDO $connection)
    {
    }

    /**
     * @return list<array{id: string, name: string}>
     */
    public function listTypes(): array
    {
        $statement = $this->connection->query(
            'SELECT id, name FROM attendance_session_types '
            . 'WHERE is_active = 1 ORDER BY name ASC, id ASC',
        );

        return array_map(
            static fn (array $row): array => [
                'id' => (string) $row['id'],
                'name' => (string) $row['name'],
            ],
            $statement->fetchAll(),
        );
    }

    /**
     * @return array{id: string, name: string}
     */
    public function createType(string $actorId, mixed $name): array
    {
        $typeName = $this->requiredText($name, 'El tipo de actividad', 160);
        $id = Uuid::v4();

        try {
            $this->transaction(function () use ($actorId, $id, $typeName): void {
                $statement = $this->connection->prepare(
                    'INSERT INTO attendance_session_types (id, name) VALUES (:id, :name)',
                );
                $statement->execute(['id' => $id, 'name' => $typeName]);
                $this->writeAudit(
                    $actorId,
                    $id,
                    'attendance_type_created',
                    null,
                    ['name' => $typeName],
                );
            });
        } catch (PDOException $exception) {
            if ($exception->getCode() === '23000') {
                throw new ApiException('Ya existe un tipo de actividad con ese nombre.', 409);
            }

            throw $exception;
        }

        return ['id' => $id, 'name' => $typeName];
    }

    /**
     * @param array{search: string, status: string, dateFrom: ?string, dateTo: ?string, typeId: ?string, page: int, perPage: int} $filters
     * @return array{items: list<array<string, mixed>>, pagination: array{page: int, perPage: int, total: int, pageCount: int}}
     */
    public function listSessions(array $filters): array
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
        [$where, $parameters] = $this->sessionConditions(
            $search,
            $filters['status'],
            $dateFrom,
            $dateTo,
            $filters['typeId'],
        );
        $count = $this->connection->prepare(
            'SELECT COUNT(*) FROM attendance_sessions s '
            . 'JOIN attendance_session_types t ON t.id = s.session_type_id'
            . $where,
        );
        $count->execute($parameters);
        $total = (int) $count->fetchColumn();

        $statement = $this->connection->prepare(
            'SELECT s.id, s.session_date, s.start_time, s.title, s.notes, s.status, '
            . 's.created_by, s.closed_by, s.closed_at, s.created_at, s.updated_at, '
            . 't.name AS type_name, creator.username AS creator_name, closer.username AS closer_name, '
            . 'COUNT(r.id) AS participant_count, '
            . 'COALESCE(SUM(mt.code = \'present\'), 0) AS present_count, '
            . 'COALESCE(SUM(mt.code = \'absent\'), 0) AS absent_count, '
            . 'COALESCE(SUM(mt.code = \'justified\'), 0) AS justified_count, '
            . 'COALESCE(SUM(mt.code = \'pending\'), 0) AS pending_count '
            . 'FROM attendance_sessions s '
            . 'JOIN attendance_session_types t ON t.id = s.session_type_id '
            . 'JOIN users creator ON creator.id = s.created_by '
            . 'LEFT JOIN users closer ON closer.id = s.closed_by '
            . 'LEFT JOIN attendance_records r ON r.session_id = s.id '
            . 'LEFT JOIN attendance_mark_types mt ON mt.id = r.mark_type_id'
            . $where
            . ' GROUP BY s.id, s.session_date, s.start_time, s.title, s.notes, s.status, '
            . 's.created_by, s.closed_by, s.closed_at, s.created_at, s.updated_at, '
            . 't.name, creator.username, closer.username '
            . 'ORDER BY s.session_date DESC, s.start_time DESC, s.created_at DESC, s.id DESC '
            . 'LIMIT :limit OFFSET :offset',
        );
        $this->bindQueryParameters($statement, $parameters);
        $statement->bindValue(':limit', $filters['perPage'], PDO::PARAM_INT);
        $statement->bindValue(
            ':offset',
            ($filters['page'] - 1) * $filters['perPage'],
            PDO::PARAM_INT,
        );
        $statement->execute();

        return [
            'items' => array_map(
                fn (array $row): array => $this->formatSessionSummary($row),
                $statement->fetchAll(),
            ),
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
    public function createSession(string $actorId, array $payload): string
    {
        $this->assertKnownFields($payload, [
            'sessionTypeId',
            'sessionDate',
            'startTime',
            'title',
            'notes',
        ]);
        $typeId = $payload['sessionTypeId'] ?? null;

        if (!is_string($typeId)) {
            throw new ApiException('Selecciona un tipo de actividad.', 422);
        }
        $this->assertUuid($typeId);
        $sessionDate = $this->requiredDate($payload['sessionDate'] ?? null, 'La fecha');
        $startTime = $this->optionalTime($payload['startTime'] ?? null);
        $title = $this->requiredText($payload['title'] ?? null, 'El nombre de la actividad', 200);
        $notes = $this->optionalText($payload['notes'] ?? null, 'Las observaciones', 2000, true);
        $sessionId = Uuid::v4();

        $this->transaction(function () use (
            $actorId,
            $sessionId,
            $typeId,
            $sessionDate,
            $startTime,
            $title,
            $notes,
        ): void {
            $type = $this->connection->prepare(
                'SELECT id FROM attendance_session_types WHERE id = :id AND is_active = 1',
            );
            $type->execute(['id' => $typeId]);

            if ($type->fetchColumn() === false) {
                throw new ApiException('El tipo de actividad no está disponible.', 422);
            }

            $insertSession = $this->connection->prepare(
                'INSERT INTO attendance_sessions '
                . '(id, session_type_id, session_date, start_time, title, notes, created_by) '
                . 'VALUES (:id, :type_id, :session_date, :start_time, :title, :notes, :created_by)',
            );
            $insertSession->execute([
                'id' => $sessionId,
                'type_id' => $typeId,
                'session_date' => $sessionDate,
                'start_time' => $startTime,
                'title' => $title,
                'notes' => $notes,
                'created_by' => $actorId,
            ]);

            $pendingId = $this->statusIds()['pending'];
            $members = $this->connection->query(
                "SELECT id FROM monaguillos WHERE status = 'active' ORDER BY id ASC",
            )->fetchAll(PDO::FETCH_COLUMN);
            $insertRecord = $this->connection->prepare(
                'INSERT INTO attendance_records (id, session_id, monaguillo_id, mark_type_id) '
                . 'VALUES (:id, :session_id, :monaguillo_id, :mark_type_id)',
            );

            foreach ($members as $memberId) {
                $insertRecord->execute([
                    'id' => Uuid::v4(),
                    'session_id' => $sessionId,
                    'monaguillo_id' => $memberId,
                    'mark_type_id' => $pendingId,
                ]);
            }

            $this->writeAudit(
                $actorId,
                $sessionId,
                'attendance_session_created',
                null,
                ['initial_participants' => count($members)],
            );
        });

        return $sessionId;
    }

    /**
     * @return array{session: array<string, mixed>, participants: list<array<string, mixed>>}
     */
    public function showSession(
        string $id,
        bool $includeObservations,
        bool $includePhotos,
    ): array {
        $this->assertUuid($id);
        $statement = $this->connection->prepare(
            'SELECT s.id, s.session_type_id, s.session_date, s.start_time, s.title, s.notes, '
            . 's.status, s.created_by, s.closed_by, s.closed_at, s.created_at, s.updated_at, '
            . 't.name AS type_name, creator.username AS creator_name, closer.username AS closer_name '
            . 'FROM attendance_sessions s '
            . 'JOIN attendance_session_types t ON t.id = s.session_type_id '
            . 'JOIN users creator ON creator.id = s.created_by '
            . 'LEFT JOIN users closer ON closer.id = s.closed_by '
            . 'WHERE s.id = :id AND s.archived_at IS NULL',
        );
        $statement->execute(['id' => $id]);
        $row = $statement->fetch();

        if ($row === false) {
            throw new ApiException('No se encontró la sesión solicitada.', 404);
        }

        $participants = $this->connection->prepare(
            'SELECT r.id AS record_id, r.monaguillo_id, r.observation, r.recorded_at, '
            . 'm.full_name, m.status AS monaguillo_status, m.photo_key, '
            . 'mt.code AS attendance_status, recorder.username AS recorded_by '
            . 'FROM attendance_records r '
            . 'JOIN monaguillos m ON m.id = r.monaguillo_id '
            . 'LEFT JOIN attendance_mark_types mt ON mt.id = r.mark_type_id '
            . 'LEFT JOIN users recorder ON recorder.id = r.recorded_by '
            . 'WHERE r.session_id = :session_id '
            . 'ORDER BY m.full_name ASC, m.id ASC',
        );
        $participants->execute(['session_id' => $id]);
        $items = [];

        foreach ($participants->fetchAll() as $participant) {
            $item = [
                'id' => (string) $participant['record_id'],
                'monaguilloId' => (string) $participant['monaguillo_id'],
                'fullName' => (string) $participant['full_name'],
                'isActive' => $participant['monaguillo_status'] === 'active',
                'status' => is_string($participant['attendance_status'])
                    ? (string) $participant['attendance_status']
                    : 'unclassified',
                'photoUrl' => $includePhotos && $participant['photo_key'] !== null
                    ? '/api/monaguillos/' . rawurlencode((string) $participant['monaguillo_id']) . '/photo'
                    : null,
                'recordedBy' => $participant['recorded_by'] === null
                    ? null
                    : (string) $participant['recorded_by'],
                'recordedAt' => $participant['recorded_at'] === null
                    ? null
                    : (string) $participant['recorded_at'],
            ];

            if ($includeObservations) {
                $item['observation'] = $participant['observation'] === null
                    ? null
                    : (string) $participant['observation'];
            }

            $items[] = $item;
        }

        $session = $this->formatSession($row);
        $session['summary'] = $this->summarizeParticipants($items);

        return [
            'session' => $session,
            'participants' => $items,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function updateSession(string $actorId, string $id, array $payload): void
    {
        $this->assertKnownFields($payload, ['sessionTypeId', 'sessionDate', 'startTime', 'title', 'notes']);
        $this->assertUuid($id);

        if ($payload === []) {
            throw new ApiException('No hay cambios para guardar.', 422);
        }

        $this->transaction(function () use ($actorId, $id, $payload): void {
            $current = $this->lockSession($id);

            if ($current['status'] !== 'open') {
                throw new ApiException('Reabre la sesión antes de modificarla.', 409);
            }

            $typeId = array_key_exists('sessionTypeId', $payload)
                ? $payload['sessionTypeId']
                : (string) $current['session_type_id'];
            if (!is_string($typeId)) {
                throw new ApiException('El tipo de actividad no es válido.', 422);
            }
            $this->assertUuid($typeId);
            $this->assertActiveType($typeId);
            $sessionDate = array_key_exists('sessionDate', $payload)
                ? $this->requiredDate($payload['sessionDate'], 'La fecha')
                : (string) $current['session_date'];
            $startTime = array_key_exists('startTime', $payload)
                ? $this->optionalTime($payload['startTime'])
                : ($current['start_time'] === null ? null : (string) $current['start_time']);
            $title = array_key_exists('title', $payload)
                ? $this->requiredText($payload['title'], 'El nombre de la actividad', 200)
                : (string) $current['title'];
            $notes = array_key_exists('notes', $payload)
                ? $this->optionalText($payload['notes'], 'Las observaciones', 2000, true)
                : ($current['notes'] === null ? null : (string) $current['notes']);
            $values = [
                'sessionTypeId' => $typeId,
                'sessionDate' => $sessionDate,
                'startTime' => $startTime,
                'title' => $title,
                'notes' => $notes,
            ];
            $previous = [
                'sessionTypeId' => (string) $current['session_type_id'],
                'sessionDate' => (string) $current['session_date'],
                'startTime' => $current['start_time'] === null
                    ? null
                    : (string) $current['start_time'],
                'title' => (string) $current['title'],
                'notes' => $current['notes'] === null ? null : (string) $current['notes'],
            ];
            $changedFields = [];

            foreach ($values as $field => $value) {
                if ($previous[$field] !== $value) {
                    $changedFields[] = $field;
                }
            }

            if ($changedFields === []) {
                return;
            }

            $update = $this->connection->prepare(
                'UPDATE attendance_sessions SET session_type_id = :type_id, '
                . 'session_date = :session_date, start_time = :start_time, title = :title, '
                . 'notes = :notes, version = version + 1 WHERE id = :id',
            );
            $update->execute([
                'type_id' => $typeId,
                'session_date' => $sessionDate,
                'start_time' => $startTime,
                'title' => $title,
                'notes' => $notes,
                'id' => $id,
            ]);
            $this->writeAudit(
                $actorId,
                $id,
                'attendance_session_updated',
                ['changed_fields' => $changedFields],
                ['changed_fields' => $changedFields],
            );
        });
    }

    public function setSessionStatus(string $actorId, string $id, string $status): void
    {
        $this->assertUuid($id);

        if (!in_array($status, ['open', 'closed'], true)) {
            throw new ApiException('El estado de sesión no es válido.', 422);
        }

        $this->transaction(function () use ($actorId, $id, $status): void {
            $current = $this->lockSession($id);

            if ($current['status'] === $status) {
                return;
            }

            $closedBy = $status === 'closed' ? $actorId : null;
            $closedAt = $status === 'closed' ? gmdate('Y-m-d H:i:s') : null;
            $statement = $this->connection->prepare(
                'UPDATE attendance_sessions SET status = :status, closed_by = :closed_by, '
                . 'closed_at = :closed_at, version = version + 1 WHERE id = :id',
            );
            $statement->execute([
                'status' => $status,
                'closed_by' => $closedBy,
                'closed_at' => $closedAt,
                'id' => $id,
            ]);
            $this->writeAudit(
                $actorId,
                $id,
                $status === 'closed' ? 'attendance_session_closed' : 'attendance_session_reopened',
                ['status' => (string) $current['status']],
                ['status' => $status],
            );
        });
    }

    /**
     * @return list<array{id: string, fullName: string}>
     */
    public function listEligibleParticipants(string $sessionId): array
    {
        $this->assertUuid($sessionId);
        $session = $this->loadSession($sessionId);

        if ($session['status'] !== 'open') {
            return [];
        }

        $statement = $this->connection->prepare(
            "SELECT m.id, m.full_name FROM monaguillos m "
            . "WHERE m.status = 'active' AND NOT EXISTS ("
            . 'SELECT 1 FROM attendance_records r '
            . 'WHERE r.session_id = :session_id AND r.monaguillo_id = m.id'
            . ') ORDER BY m.full_name ASC, m.id ASC',
        );
        $statement->execute(['session_id' => $sessionId]);

        return array_map(
            static fn (array $row): array => [
                'id' => (string) $row['id'],
                'fullName' => (string) $row['full_name'],
            ],
            $statement->fetchAll(),
        );
    }

    public function addParticipant(string $actorId, string $sessionId, string $monaguilloId): void
    {
        $this->assertUuid($sessionId);
        $this->assertUuid($monaguilloId);

        $this->transaction(function () use ($actorId, $sessionId, $monaguilloId): void {
            $session = $this->lockSession($sessionId);

            if ($session['status'] !== 'open') {
                throw new ApiException('Reabre la sesión antes de agregar participantes.', 409);
            }

            $member = $this->connection->prepare(
                "SELECT full_name FROM monaguillos WHERE id = :id AND status = 'active'",
            );
            $member->execute(['id' => $monaguilloId]);
            $fullName = $member->fetchColumn();

            if ($fullName === false) {
                throw new ApiException('El monaguillo no está activo o no existe.', 404);
            }

            $pendingId = $this->statusIds()['pending'];
            try {
                $insert = $this->connection->prepare(
                    'INSERT INTO attendance_records (id, session_id, monaguillo_id, mark_type_id) '
                    . 'VALUES (:id, :session_id, :monaguillo_id, :mark_type_id)',
                );
                $insert->execute([
                    'id' => Uuid::v4(),
                    'session_id' => $sessionId,
                    'monaguillo_id' => $monaguilloId,
                    'mark_type_id' => $pendingId,
                ]);
            } catch (PDOException $exception) {
                if ($exception->getCode() === '23000') {
                    throw new ApiException('Este monaguillo ya forma parte de la sesión.', 409);
                }

                throw $exception;
            }

            $this->writeAudit(
                $actorId,
                $sessionId,
                'attendance_participant_added',
                null,
                ['monaguillo_id' => $monaguilloId],
            );
        });
    }

    /**
     * @param list<array<string, mixed>> $records
     */
    public function saveRecords(string $actorId, string $sessionId, array $records): void
    {
        $this->assertUuid($sessionId);

        if ($records === [] || count($records) > 200) {
            throw new ApiException('Selecciona entre 1 y 200 registros de asistencia.', 422);
        }

        $validated = [];
        $seen = [];
        foreach ($records as $record) {
            if (!is_array($record)) {
                throw new ApiException('Un registro de asistencia no es válido.', 422);
            }
            $this->assertKnownFields($record, ['monaguilloId', 'status', 'observation']);
            $monaguilloId = $record['monaguilloId'] ?? null;
            $status = $record['status'] ?? null;
            if (!is_string($monaguilloId) || !is_string($status)) {
                throw new ApiException('El monaguillo y el estado son obligatorios.', 422);
            }
            $this->assertUuid($monaguilloId);
            if (!in_array($status, self::STATUSES, true)) {
                throw new ApiException('El estado de asistencia no es válido.', 422);
            }
            if (isset($seen[$monaguilloId])) {
                throw new ApiException('No repitas un monaguillo en el mismo guardado.', 422);
            }
            $seen[$monaguilloId] = true;
            $validated[] = [
                'monaguilloId' => $monaguilloId,
                'status' => $status,
                'hasObservation' => array_key_exists('observation', $record),
                'observation' => array_key_exists('observation', $record)
                    ? $this->optionalText($record['observation'], 'La observación', 1000, true)
                    : null,
            ];
        }

        $statusIds = $this->statusIds();
        $this->transaction(function () use ($actorId, $sessionId, $validated, $statusIds): void {
            $session = $this->lockSession($sessionId);

            if ($session['status'] !== 'open') {
                throw new ApiException('Reabre la sesión antes de modificar asistencias.', 409);
            }

            $find = $this->connection->prepare(
                'SELECT r.id, r.observation, mt.code AS status '
                . 'FROM attendance_records r '
                . 'LEFT JOIN attendance_mark_types mt ON mt.id = r.mark_type_id '
                . 'WHERE r.session_id = :session_id AND r.monaguillo_id = :monaguillo_id '
                . 'FOR UPDATE',
            );
            $update = $this->connection->prepare(
                'UPDATE attendance_records SET mark_type_id = :mark_type_id, '
                . 'observation = :observation, recorded_by = :recorded_by, '
                . 'recorded_at = UTC_TIMESTAMP(), version = version + 1 WHERE id = :id',
            );

            foreach ($validated as $record) {
                $find->execute([
                    'session_id' => $sessionId,
                    'monaguillo_id' => $record['monaguilloId'],
                ]);
                $current = $find->fetch();

                if ($current === false) {
                    throw new ApiException(
                        'El monaguillo no forma parte de esta sesión. Agrégalo explícitamente primero.',
                        409,
                    );
                }

                $previousStatus = is_string($current['status'])
                    ? (string) $current['status']
                    : 'unclassified';
                $previousObservation = $current['observation'] === null
                    ? null
                    : (string) $current['observation'];
                $nextObservation = $record['hasObservation']
                    ? $record['observation']
                    : $previousObservation;

                if (
                    $previousStatus === $record['status']
                    && $previousObservation === $nextObservation
                ) {
                    continue;
                }

                $update->execute([
                    'mark_type_id' => $statusIds[$record['status']],
                    'observation' => $nextObservation,
                    'recorded_by' => $actorId,
                    'id' => $current['id'],
                ]);
                $this->writeAudit(
                    $actorId,
                    (string) $current['id'],
                    'attendance_record_updated',
                    ['status' => $previousStatus],
                    [
                        'status' => $record['status'],
                        'observation_changed' => $previousObservation !== $nextObservation,
                    ],
                );
            }
        });
    }

    /**
     * @param array{dateFrom: ?string, dateTo: ?string} $filters
     * @return array{totalSessions: int, present: int, absent: int, justified: int, pending: int, unclassified: int, percentage: ?float, hasAttendanceData: bool}
     */
    public function statistics(array $filters): array
    {
        [$where, $parameters] = $this->dateConditions(
            $this->filterDate($filters['dateFrom'], 'Fecha inicial'),
            $this->filterDate($filters['dateTo'], 'Fecha final'),
        );
        $statement = $this->connection->prepare(
            'SELECT COUNT(DISTINCT s.id) AS total_sessions, COUNT(r.id) AS total_records, '
            . 'COALESCE(SUM(mt.code = \'present\'), 0) AS present_count, '
            . 'COALESCE(SUM(mt.code = \'absent\'), 0) AS absent_count, '
            . 'COALESCE(SUM(mt.code = \'justified\'), 0) AS justified_count, '
            . 'COALESCE(SUM(mt.code = \'pending\'), 0) AS pending_count, '
            . 'COALESCE(SUM(r.id IS NOT NULL AND mt.code IS NULL), 0) AS unclassified_count '
            . 'FROM attendance_sessions s '
            . 'LEFT JOIN attendance_records r ON r.session_id = s.id '
            . 'LEFT JOIN attendance_mark_types mt ON mt.id = r.mark_type_id'
            . $where,
        );
        $statement->execute($parameters);
        $row = $statement->fetch();
        $present = (int) $row['present_count'];
        $absent = (int) $row['absent_count'];
        $justified = (int) $row['justified_count'];
        $denominator = $present + $absent + $justified;

        return [
            'totalSessions' => (int) $row['total_sessions'],
            'present' => $present,
            'absent' => $absent,
            'justified' => $justified,
            'pending' => (int) $row['pending_count'],
            'unclassified' => (int) $row['unclassified_count'],
            'percentage' => $denominator === 0
                ? null
                : round(($present / $denominator) * 100, 1),
            'hasAttendanceData' => $denominator > 0,
        ];
    }

    /**
     * @param array{dateFrom: ?string, dateTo: ?string, page: int, perPage: int} $filters
     * @return array{items: list<array<string, mixed>>, pagination: array{page: int, perPage: int, total: int, pageCount: int}}
     */
    public function history(
        string $monaguilloId,
        array $filters,
        bool $includeObservations,
    ): array {
        $this->assertUuid($monaguilloId);
        $this->assertPagination($filters['page'], $filters['perPage']);
        $exists = $this->connection->prepare('SELECT 1 FROM monaguillos WHERE id = :id');
        $exists->execute(['id' => $monaguilloId]);

        if ($exists->fetchColumn() === false) {
            throw new ApiException('No se encontró el expediente solicitado.', 404);
        }

        [$dateWhere, $parameters] = $this->dateConditions(
            $this->filterDate($filters['dateFrom'], 'Fecha inicial'),
            $this->filterDate($filters['dateTo'], 'Fecha final'),
        );
        $where = ' WHERE r.monaguillo_id = :monaguillo_id AND s.archived_at IS NULL'
            . str_replace(' WHERE ', ' AND ', $dateWhere);
        $parameters['monaguillo_id'] = $monaguilloId;
        $count = $this->connection->prepare(
            'SELECT COUNT(*) FROM attendance_records r '
            . 'JOIN attendance_sessions s ON s.id = r.session_id'
            . $where,
        );
        $count->execute($parameters);
        $total = (int) $count->fetchColumn();
        $statement = $this->connection->prepare(
            'SELECT s.id AS session_id, s.session_date, s.start_time, s.title, '
            . 't.name AS type_name, mt.code AS attendance_status, r.recorded_at, '
            . 'recorder.username AS recorded_by, r.observation '
            . 'FROM attendance_records r '
            . 'JOIN attendance_sessions s ON s.id = r.session_id '
            . 'JOIN attendance_session_types t ON t.id = s.session_type_id '
            . 'LEFT JOIN attendance_mark_types mt ON mt.id = r.mark_type_id '
            . 'LEFT JOIN users recorder ON recorder.id = r.recorded_by'
            . $where
            . ' ORDER BY s.session_date DESC, s.start_time DESC, s.created_at DESC, s.id DESC '
            . 'LIMIT :limit OFFSET :offset',
        );
        $this->bindQueryParameters($statement, $parameters);
        $statement->bindValue(':limit', $filters['perPage'], PDO::PARAM_INT);
        $statement->bindValue(
            ':offset',
            ($filters['page'] - 1) * $filters['perPage'],
            PDO::PARAM_INT,
        );
        $statement->execute();
        $items = [];

        foreach ($statement->fetchAll() as $row) {
            $item = [
                'sessionId' => (string) $row['session_id'],
                'sessionDate' => (string) $row['session_date'],
                'activity' => $row['title'] === null || $row['title'] === ''
                    ? (string) $row['type_name']
                    : (string) $row['title'],
                'status' => is_string($row['attendance_status'])
                    ? (string) $row['attendance_status']
                    : 'unclassified',
                'recordedAt' => $row['recorded_at'] === null
                    ? null
                    : (string) $row['recorded_at'],
                'recordedBy' => $row['recorded_by'] === null
                    ? null
                    : (string) $row['recorded_by'],
            ];

            if ($includeObservations) {
                $item['observation'] = $row['observation'] === null
                    ? null
                    : (string) $row['observation'];
            }

            $items[] = $item;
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
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatSessionSummary(array $row): array
    {
        $present = (int) $row['present_count'];
        $absent = (int) $row['absent_count'];
        $justified = (int) $row['justified_count'];
        $denominator = $present + $absent + $justified;

        return [
            'id' => (string) $row['id'],
            'sessionDate' => (string) $row['session_date'],
            'startTime' => $row['start_time'] === null ? null : (string) $row['start_time'],
            'title' => $row['title'] === null ? '' : (string) $row['title'],
            'typeName' => (string) $row['type_name'],
            'status' => (string) $row['status'],
            'createdBy' => (string) $row['creator_name'],
            'closedBy' => $row['closer_name'] === null ? null : (string) $row['closer_name'],
            'closedAt' => $row['closed_at'] === null ? null : (string) $row['closed_at'],
            'createdAt' => (string) $row['created_at'],
            'updatedAt' => (string) $row['updated_at'],
            'summary' => [
                'participants' => (int) $row['participant_count'],
                'present' => $present,
                'absent' => $absent,
                'justified' => $justified,
                'pending' => (int) $row['pending_count'],
                'unclassified' => max(
                    0,
                    (int) $row['participant_count']
                        - $present
                        - $absent
                        - $justified
                        - (int) $row['pending_count'],
                ),
                'percentage' => $denominator === 0
                    ? null
                    : round(($present / $denominator) * 100, 1),
            ],
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatSession(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'sessionTypeId' => (string) $row['session_type_id'],
            'typeName' => (string) $row['type_name'],
            'sessionDate' => (string) $row['session_date'],
            'startTime' => $row['start_time'] === null ? null : (string) $row['start_time'],
            'title' => $row['title'] === null ? '' : (string) $row['title'],
            'notes' => $row['notes'] === null ? null : (string) $row['notes'],
            'status' => (string) $row['status'],
            'createdBy' => (string) $row['creator_name'],
            'closedBy' => $row['closed_by'] === null ? null : (string) $row['closer_name'],
            'closedAt' => $row['closed_at'] === null ? null : (string) $row['closed_at'],
            'createdAt' => (string) $row['created_at'],
            'updatedAt' => (string) $row['updated_at'],
        ];
    }

    /**
     * @param list<array<string, mixed>> $participants
     * @return array{participants: int, present: int, absent: int, justified: int, pending: int, unclassified: int, percentage: ?float}
     */
    private function summarizeParticipants(array $participants): array
    {
        $counts = [
            'present' => 0,
            'absent' => 0,
            'justified' => 0,
            'pending' => 0,
            'unclassified' => 0,
        ];

        foreach ($participants as $participant) {
            $status = $participant['status'];
            if (is_string($status) && array_key_exists($status, $counts)) {
                $counts[$status]++;
            } else {
                $counts['unclassified']++;
            }
        }

        $denominator = $counts['present'] + $counts['absent'] + $counts['justified'];

        return [
            'participants' => count($participants),
            ...$counts,
            'percentage' => $denominator === 0
                ? null
                : round(($counts['present'] / $denominator) * 100, 1),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function loadSession(string $id): array
    {
        $this->assertUuid($id);
        $statement = $this->connection->prepare(
            'SELECT id, status FROM attendance_sessions '
            . 'WHERE id = :id AND archived_at IS NULL',
        );
        $statement->execute(['id' => $id]);
        $row = $statement->fetch();

        if ($row === false) {
            throw new ApiException('No se encontró la sesión solicitada.', 404);
        }

        return $row;
    }

    /**
     * @return array<string, mixed>
     */
    private function lockSession(string $id): array
    {
        $this->assertUuid($id);
        $statement = $this->connection->prepare(
            'SELECT id, session_type_id, session_date, start_time, title, notes, status '
            . 'FROM attendance_sessions WHERE id = :id AND archived_at IS NULL FOR UPDATE',
        );
        $statement->execute(['id' => $id]);
        $row = $statement->fetch();

        if ($row === false) {
            throw new ApiException('No se encontró la sesión solicitada.', 404);
        }

        return $row;
    }

    private function assertActiveType(string $typeId): void
    {
        $statement = $this->connection->prepare(
            'SELECT 1 FROM attendance_session_types WHERE id = :id AND is_active = 1',
        );
        $statement->execute(['id' => $typeId]);

        if ($statement->fetchColumn() === false) {
            throw new ApiException('El tipo de actividad no está disponible.', 422);
        }
    }

    /**
     * @return array<string, string>
     */
    private function statusIds(): array
    {
        $statement = $this->connection->query(
            "SELECT code, id FROM attendance_mark_types "
            . "WHERE is_active = 1 AND code IN ('pending', 'present', 'absent', 'justified')",
        );
        $rows = $statement->fetchAll(PDO::FETCH_KEY_PAIR);
        $ids = [];

        foreach (self::STATUSES as $status) {
            if (!isset($rows[$status])) {
                throw new \RuntimeException('A required attendance status is unavailable.');
            }
            $ids[$status] = (string) $rows[$status];
        }

        return $ids;
    }

    /**
     * @return array{string, array<string, string>}
     */
    private function sessionConditions(
        string $search,
        string $status,
        ?string $dateFrom,
        ?string $dateTo,
        ?string $typeId,
    ): array {
        $conditions = ['s.archived_at IS NULL'];
        $parameters = [];

        if ($search !== '') {
            $escaped = strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']);
            $conditions[] = "(s.title LIKE :search_title ESCAPE '!' "
                . "OR t.name LIKE :search_type ESCAPE '!')";
            $parameters['search_title'] = '%' . $escaped . '%';
            $parameters['search_type'] = '%' . $escaped . '%';
        }
        if ($status !== 'all') {
            $conditions[] = 's.status = :status';
            $parameters['status'] = $status;
        }
        if ($dateFrom !== null) {
            $conditions[] = 's.session_date >= :date_from';
            $parameters['date_from'] = $dateFrom;
        }
        if ($dateTo !== null) {
            $conditions[] = 's.session_date <= :date_to';
            $parameters['date_to'] = $dateTo;
        }
        if ($typeId !== null) {
            $conditions[] = 's.session_type_id = :type_id';
            $parameters['type_id'] = $typeId;
        }

        return [' WHERE ' . implode(' AND ', $conditions), $parameters];
    }

    /**
     * @return array{string, array<string, string>}
     */
    private function dateConditions(?string $dateFrom, ?string $dateTo): array
    {
        if ($dateFrom !== null && $dateTo !== null && $dateFrom > $dateTo) {
            throw new ApiException('El periodo de fechas no es válido.', 422);
        }

        $conditions = ['s.archived_at IS NULL'];
        $parameters = [];

        if ($dateFrom !== null) {
            $conditions[] = 's.session_date >= :date_from';
            $parameters['date_from'] = $dateFrom;
        }
        if ($dateTo !== null) {
            $conditions[] = 's.session_date <= :date_to';
            $parameters['date_to'] = $dateTo;
        }

        return [' WHERE ' . implode(' AND ', $conditions), $parameters];
    }

    /**
     * @param array<string, string> $parameters
     */
    private function bindQueryParameters(\PDOStatement $statement, array $parameters): void
    {
        foreach ($parameters as $name => $value) {
            $statement->bindValue(':' . $name, $value, PDO::PARAM_STR);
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
            'module' => 'attendance',
            'action' => $action,
            'entity_type' => 'attendance',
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

    private function requiredDate(mixed $value, string $label): string
    {
        if (!is_string($value) || $value === '') {
            throw new ApiException($label . ' es obligatoria.', 422);
        }

        $date = $this->filterDate($value, $label);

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
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            throw new ApiException($label . ' debe usar el formato AAAA-MM-DD.', 422);
        }
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        $errors = DateTimeImmutable::getLastErrors();

        if (
            $date === false
            || ($errors !== false && ($errors['warning_count'] > 0 || $errors['error_count'] > 0))
            || $date->format('Y-m-d') !== $value
        ) {
            throw new ApiException($label . ' no es una fecha válida.', 422);
        }

        return $value;
    }

    private function optionalTime(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (!is_string($value) || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $value)) {
            throw new ApiException('La hora debe usar el formato HH:MM.', 422);
        }

        return $value . ':00';
    }

    private function requiredText(mixed $value, string $label, int $maximum): string
    {
        if (!is_string($value)) {
            throw new ApiException($label . ' es obligatorio.', 422);
        }
        $value = trim($value);

        if (
            $value === ''
            || $this->hasInvalidText($value)
            || $this->textLength($value) > $maximum
        ) {
            throw new ApiException($label . ' no es válido o supera la longitud permitida.', 422);
        }

        return $value;
    }

    private function optionalText(
        mixed $value,
        string $label,
        int $maximum,
        bool $allowLineBreaks = false,
    ): ?string {
        if ($value === null) {
            return null;
        }
        if (!is_string($value)) {
            throw new ApiException($label . ' no es válido.', 422);
        }
        $value = trim($value);

        if ($value === '') {
            return null;
        }
        if (
            $this->hasInvalidText($value, $allowLineBreaks)
            || $this->textLength($value) > $maximum
        ) {
            throw new ApiException($label . ' no es válido o supera la longitud permitida.', 422);
        }

        return $value;
    }

    private function hasInvalidText(string $value, bool $allowLineBreaks = false): bool
    {
        if (preg_match('//u', $value) !== 1) {
            return true;
        }
        $pattern = $allowLineBreaks
            ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u'
            : '/[\x00-\x1F\x7F]/u';

        return preg_match($pattern, $value) === 1;
    }

    private function textLength(string $value): int
    {
        $length = preg_match_all('/./us', $value);

        return $length === false ? PHP_INT_MAX : $length;
    }

    private function assertUuid(string $value): void
    {
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $value)) {
            throw new ApiException('El identificador no es válido.', 422);
        }
    }

    /**
     * @param list<string> $allowed
     * @param array<string, mixed> $payload
     */
    private function assertKnownFields(array $payload, array $allowed): void
    {
        if (array_diff(array_keys($payload), $allowed) !== []) {
            throw new ApiException('La solicitud contiene campos no permitidos.', 422);
        }
    }

    private function assertPagination(int $page, int $perPage): void
    {
        if ($page < 1 || $page > 1000000 || $perPage < 5 || $perPage > 100) {
            throw new ApiException('Los parámetros de paginación no son válidos.', 422);
        }
    }
}
