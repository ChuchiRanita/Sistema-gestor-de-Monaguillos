<?php

declare(strict_types=1);

namespace App\Infrastructure\MassSchedules;

use App\Http\ApiException;
use App\Support\Uuid;
use DateTimeImmutable;
use PDO;
use Throwable;

final class MassScheduleAdministration
{
    public function __construct(private readonly PDO $connection)
    {
    }

    /**
     * @return array{services: list<array<string, mixed>>}
     */
    public function listServices(): array
    {
        $rows = $this->connection->query(
            'SELECT id, name, description, is_active, created_at, updated_at '
            . 'FROM services ORDER BY is_active DESC, name ASC, id ASC',
        )->fetchAll();

        return [
            'services' => array_map(
                fn (array $row): array => $this->formatService($row),
                $rows,
            ),
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function saveService(string $actorId, ?string $serviceId, array $payload): array
    {
        $allowed = ['name', 'description', 'isActive'];
        if ($payload === [] || array_diff(array_keys($payload), $allowed) !== []) {
            throw new ApiException('El tipo de servicio contiene campos no permitidos.', 422);
        }

        $name = $this->requiredText($payload['name'] ?? null, 'El nombre', 160);
        $description = $this->optionalText($payload['description'] ?? null, 2000);
        $isActive = $serviceId === null
            ? true
            : $this->booleanValue($payload['isActive'] ?? null, 'El estado');

        return $this->transaction(function () use (
            $actorId,
            $serviceId,
            $name,
            $description,
            $isActive,
        ): array {
            if ($serviceId !== null) {
                $this->assertUuid($serviceId);
            }

            $duplicate = $this->connection->prepare(
                'SELECT id FROM services WHERE name = :name'
                . ($serviceId === null ? '' : ' AND id <> :id')
                . ' LIMIT 1',
            );
            $parameters = ['name' => $name];
            if ($serviceId !== null) {
                $parameters['id'] = $serviceId;
            }
            $duplicate->execute($parameters);
            if ($duplicate->fetchColumn() !== false) {
                throw new ApiException('Ya existe un tipo de servicio con ese nombre.', 409);
            }

            if ($serviceId === null) {
                $serviceId = Uuid::v4();
                $statement = $this->connection->prepare(
                    'INSERT INTO services (id, name, description, is_active) '
                    . 'VALUES (:id, :name, :description, 1)',
                );
                $statement->execute([
                    'id' => $serviceId,
                    'name' => $name,
                    'description' => $description,
                ]);
                $this->writeAudit($actorId, 'service', $serviceId, 'created', null, [
                    'name' => $name,
                    'description' => $description,
                    'isActive' => true,
                ]);
            } else {
                $current = $this->findService($serviceId, true);
                $statement = $this->connection->prepare(
                    'UPDATE services SET name = :name, description = :description, '
                    . 'is_active = :is_active WHERE id = :id',
                );
                $statement->execute([
                    'id' => $serviceId,
                    'name' => $name,
                    'description' => $description,
                    'is_active' => $isActive ? 1 : 0,
                ]);
                $this->writeAudit(
                    $actorId,
                    'service',
                    $serviceId,
                    'updated',
                    [
                        'name' => (string) $current['name'],
                        'description' => $current['description'],
                        'isActive' => (bool) $current['is_active'],
                    ],
                    [
                        'name' => $name,
                        'description' => $description,
                        'isActive' => $isActive,
                    ],
                );
            }

            return $this->formatService($this->findService($serviceId));
        });
    }

    /**
     * @return array{periods: list<array<string, mixed>>}
     */
    public function listPeriods(): array
    {
        $rows = $this->connection->query(
            'SELECT periods.id, periods.valid_from, periods.valid_to, periods.copy_from_period_id, '
            . 'periods.created_at, COUNT(entries.id) AS schedule_count, '
            . 'COUNT(DISTINCT entries.monaguillo_id) AS monaguillo_count '
            . 'FROM mass_schedule_periods AS periods '
            . 'LEFT JOIN monaguillo_services AS entries ON entries.period_id = periods.id '
            . 'GROUP BY periods.id, periods.valid_from, periods.valid_to, '
            . 'periods.copy_from_period_id, periods.created_at '
            . 'ORDER BY periods.valid_from DESC, periods.id DESC',
        )->fetchAll();

        return [
            'periods' => array_map(
                fn (array $row): array => $this->formatPeriod($row),
                $rows,
            ),
        ];
    }

    /**
     * @return array{period: array<string, mixed>, assignments: list<array<string, mixed>>}
     */
    public function showPeriod(string $periodId): array
    {
        $period = $this->findPeriod($periodId);
        $statement = $this->connection->prepare(
            'SELECT entries.id, entries.monaguillo_id, monaguillos.full_name, '
            . 'monaguillos.status AS monaguillo_status, entries.service_id, '
            . 'COALESCE(entries.service_name_snapshot, services.name) AS service_name, '
            . 'entries.weekday, entries.service_time, entries.status '
            . 'FROM monaguillo_services AS entries '
            . 'JOIN monaguillos ON monaguillos.id = entries.monaguillo_id '
            . 'JOIN services ON services.id = entries.service_id '
            . 'WHERE entries.period_id = :period_id '
            . 'ORDER BY monaguillos.last_name ASC, monaguillos.first_name ASC, '
            . 'monaguillos.full_name ASC, entries.weekday ASC, entries.service_time ASC, '
            . 'service_name ASC',
        );
        $statement->execute(['period_id' => $periodId]);
        $assignments = array_map(
            fn (array $row): array => $this->formatAssignment($row),
            $statement->fetchAll(),
        );

        return ['period' => $period, 'assignments' => $assignments];
    }

    /**
     * @return array{monaguillos: list<array{id: string, fullName: string}>}
     */
    public function activeMonaguillos(): array
    {
        $rows = $this->connection->query(
            "SELECT id, full_name FROM monaguillos WHERE status = 'active' "
            . 'ORDER BY last_name ASC, first_name ASC, full_name ASC, id ASC',
        )->fetchAll();

        return [
            'monaguillos' => array_map(static fn (array $row): array => [
                'id' => (string) $row['id'],
                'fullName' => (string) $row['full_name'],
            ], $rows),
        ];
    }

    /**
     * @param array<string, mixed> $filters
     * @return array{period: ?array<string, mixed>, assignments: list<array<string, mixed>>, unassigned: list<array{id: string, fullName: string}>}
     */
    public function currentSchedule(array $filters): array
    {
        $weekday = $filters['weekday'] ?? null;
        if ($weekday !== null && (!is_int($weekday) || $weekday < 1 || $weekday > 7)) {
            throw new ApiException('El día de la semana no es válido.', 422);
        }

        $serviceId = $filters['serviceId'] ?? null;
        if ($serviceId !== null) {
            if (!is_string($serviceId)) {
                throw new ApiException('El tipo de servicio no es válido.', 422);
            }
            $this->assertUuid($serviceId);
        }

        $time = $filters['time'] ?? null;
        if ($time !== null && (!is_string($time) || !$this->isValidTime($time))) {
            throw new ApiException('La hora debe usar el formato HH:MM.', 422);
        }

        $memberStatus = $filters['memberStatus'] ?? 'active';
        if (!in_array($memberStatus, ['all', 'active', 'inactive'], true)) {
            throw new ApiException('El filtro de estado del monaguillo no es válido.', 422);
        }
        $search = trim(is_string($filters['search'] ?? null) ? $filters['search'] : '');
        if ($this->textLength($search) > 100) {
            throw new ApiException('La búsqueda no puede superar 100 caracteres.', 422);
        }

        $today = date('Y-m-d');
        $periodQuery = $this->connection->prepare(
            'SELECT id, valid_from, valid_to, copy_from_period_id, created_at '
            . 'FROM mass_schedule_periods '
            . 'WHERE valid_from <= :today_start AND (valid_to IS NULL OR valid_to >= :today_end) '
            . 'ORDER BY valid_from DESC LIMIT 1',
        );
        $periodQuery->execute(['today_start' => $today, 'today_end' => $today]);
        $periodRow = $periodQuery->fetch();
        $period = $periodRow === false ? null : $this->formatPeriod($periodRow);

        if ($period === null) {
            return [
                'period' => null,
                'assignments' => [],
                'unassigned' => $this->unassignedMonaguillos(null),
            ];
        }

        $conditions = [
            'entries.period_id = :period_id',
            "entries.status = 'active'",
        ];
        $parameters = ['period_id' => $period['id']];
        if ($weekday !== null) {
            $conditions[] = 'entries.weekday = :weekday';
            $parameters['weekday'] = $weekday;
        }
        if ($serviceId !== null) {
            $conditions[] = 'entries.service_id = :service_id';
            $parameters['service_id'] = $serviceId;
        }
        if ($time !== null) {
            $conditions[] = 'entries.service_time = :service_time';
            $parameters['service_time'] = $time . ':00';
        }
        if ($memberStatus !== 'all') {
            $conditions[] = 'monaguillos.status = :member_status';
            $parameters['member_status'] = $memberStatus;
        }
        if ($search !== '') {
            $conditions[] = "monaguillos.full_name LIKE :search ESCAPE '!'";
            $escaped = strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']);
            $parameters['search'] = '%' . $escaped . '%';
        }

        $statement = $this->connection->prepare(
            'SELECT entries.id, entries.monaguillo_id, monaguillos.full_name, '
            . 'monaguillos.status AS monaguillo_status, entries.service_id, '
            . 'COALESCE(entries.service_name_snapshot, services.name) AS service_name, '
            . 'entries.weekday, entries.service_time, entries.status '
            . 'FROM monaguillo_services AS entries '
            . 'JOIN monaguillos ON monaguillos.id = entries.monaguillo_id '
            . 'JOIN services ON services.id = entries.service_id '
            . 'WHERE ' . implode(' AND ', $conditions)
            . ' ORDER BY entries.weekday ASC, entries.service_time ASC, service_name ASC, '
            . 'monaguillos.last_name ASC, monaguillos.first_name ASC, monaguillos.full_name ASC',
        );
        $statement->execute($parameters);

        return [
            'period' => $period,
            'assignments' => array_map(
                fn (array $row): array => $this->formatAssignment($row),
                $statement->fetchAll(),
            ),
            'unassigned' => $this->unassignedMonaguillos($period['id']),
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{period: array<string, mixed>, copiedCount: int, changedMonaguillos: int}
     */
    public function createPeriod(string $actorId, array $payload): array
    {
        $allowed = ['validFrom', 'validTo', 'copyFromPeriodId', 'changes'];
        if (array_diff(array_keys($payload), $allowed) !== []) {
            throw new ApiException('El periodo contiene campos no permitidos.', 422);
        }

        $validFrom = $this->requiredDate($payload['validFrom'] ?? null, 'El inicio de vigencia');
        $validTo = $this->optionalDate($payload['validTo'] ?? null, 'El fin de vigencia');
        if ($validTo !== null && $validTo < $validFrom) {
            throw new ApiException('El fin de vigencia no puede ser anterior al inicio.', 422);
        }

        $copyFromPeriodId = $payload['copyFromPeriodId'] ?? null;
        if ($copyFromPeriodId !== null) {
            if (!is_string($copyFromPeriodId)) {
                throw new ApiException('El periodo de origen no es válido.', 422);
            }
            $this->assertUuid($copyFromPeriodId);
        }

        $changes = $payload['changes'] ?? [];
        if (!is_array($changes) || !array_is_list($changes) || count($changes) > 500) {
            throw new ApiException('La lista de cambios del periodo no es válida.', 422);
        }

        return $this->transaction(function () use (
            $actorId,
            $validFrom,
            $validTo,
            $copyFromPeriodId,
            $changes,
        ): array {
            $periodRows = $this->connection->query(
                'SELECT id, valid_from, valid_to FROM mass_schedule_periods '
                . 'ORDER BY valid_from ASC FOR UPDATE',
            )->fetchAll();
            foreach ($periodRows as $periodRow) {
                if ((string) $periodRow['valid_from'] >= $validFrom) {
                    throw new ApiException(
                        'Los periodos deben crearse en orden cronológico y no pueden duplicar su fecha de inicio.',
                        409,
                    );
                }
            }

            $source = null;
            if ($copyFromPeriodId !== null) {
                $source = $this->findPeriodRow($copyFromPeriodId, true);
                if ((string) $source['valid_from'] >= $validFrom) {
                    throw new ApiException('El periodo de origen debe iniciar antes del nuevo periodo.', 422);
                }
            }

            $activeMemberRows = $this->connection->query(
                "SELECT id FROM monaguillos WHERE status = 'active' ORDER BY id FOR UPDATE",
            )->fetchAll();
            $activeMembers = [];
            foreach ($activeMemberRows as $row) {
                $activeMembers[(string) $row['id']] = true;
            }

            $activeServices = [];
            foreach ($this->connection->query(
                'SELECT id, name FROM services WHERE is_active = 1',
            )->fetchAll() as $row) {
                $activeServices[(string) $row['id']] = (string) $row['name'];
            }

            $overrides = [];
            foreach ($changes as $change) {
                if (
                    !is_array($change)
                    || array_diff(array_keys($change), ['monaguilloId', 'schedules']) !== []
                    || !is_string($change['monaguilloId'] ?? null)
                    || !is_array($change['schedules'] ?? null)
                    || !array_is_list($change['schedules'])
                ) {
                    throw new ApiException('Uno de los cambios de monaguillo no es válido.', 422);
                }
                $monaguilloId = $change['monaguilloId'];
                $this->assertUuid($monaguilloId);
                if (!isset($activeMembers[$monaguilloId])) {
                    throw new ApiException('Solo se pueden programar monaguillos activos.', 422);
                }
                if (array_key_exists($monaguilloId, $overrides)) {
                    throw new ApiException('Cada monaguillo debe aparecer una sola vez en los cambios.', 422);
                }
                $overrides[$monaguilloId] = $this->validateScheduleList(
                    $change['schedules'],
                    $activeServices,
                );
            }

            $schedulesByMember = [];
            if ($source !== null) {
                $sourceEntries = $this->connection->prepare(
                    'SELECT entries.monaguillo_id, entries.service_id, '
                    . 'COALESCE(entries.service_name_snapshot, services.name) AS service_name, '
                    . 'entries.weekday, entries.service_time '
                    . 'FROM monaguillo_services AS entries '
                    . 'JOIN services ON services.id = entries.service_id '
                    . 'JOIN monaguillos ON monaguillos.id = entries.monaguillo_id '
                    . 'WHERE entries.period_id = :period_id AND monaguillos.status = \'active\' '
                    . 'AND entries.status = \'active\' '
                    . 'AND entries.weekday IS NOT NULL AND entries.service_time IS NOT NULL '
                    . 'ORDER BY entries.monaguillo_id, entries.weekday, entries.service_time, service_name',
                );
                $sourceEntries->execute(['period_id' => $copyFromPeriodId]);
                foreach ($sourceEntries->fetchAll() as $row) {
                    $monaguilloId = (string) $row['monaguillo_id'];
                    $schedulesByMember[$monaguilloId][] = [
                        'serviceId' => (string) $row['service_id'],
                        'serviceName' => (string) $row['service_name'],
                        'weekday' => (int) $row['weekday'],
                        'serviceTime' => substr((string) $row['service_time'], 0, 5),
                    ];
                }
            }
            foreach ($overrides as $monaguilloId => $schedules) {
                $schedulesByMember[$monaguilloId] = $schedules;
            }

            $periodId = Uuid::v4();
            $periodInsert = $this->connection->prepare(
                'INSERT INTO mass_schedule_periods '
                . '(id, valid_from, valid_to, copy_from_period_id, created_by) '
                . 'VALUES (:id, :valid_from, :valid_to, :copy_from_period_id, :created_by)',
            );

            $periodEndBefore = (new DateTimeImmutable($validFrom))->modify('-1 day')->format('Y-m-d');
            foreach ($periodRows as $periodRow) {
                $existingStart = (string) $periodRow['valid_from'];
                $existingEnd = $periodRow['valid_to'] === null
                    ? null
                    : (string) $periodRow['valid_to'];
                if ($existingStart < $validFrom && ($existingEnd === null || $existingEnd >= $validFrom)) {
                    if ($periodEndBefore < $existingStart) {
                        throw new ApiException('Los periodos de horarios no pueden solaparse.', 409);
                    }
                    $closePeriod = $this->connection->prepare(
                        'UPDATE mass_schedule_periods SET valid_to = :valid_to '
                        . 'WHERE id = :id',
                    );
                    $closePeriod->execute([
                        'id' => $periodRow['id'],
                        'valid_to' => $periodEndBefore,
                    ]);
                    $closeAssignments = $this->connection->prepare(
                        'UPDATE monaguillo_services SET '
                        . 'valid_to = CASE WHEN valid_to IS NULL OR valid_to > :new_end '
                        . 'THEN :new_end_value ELSE valid_to END, updated_by = :updated_by '
                        . 'WHERE period_id = :period_id',
                    );
                    $closeAssignments->execute([
                        'new_end' => $periodEndBefore,
                        'new_end_value' => $periodEndBefore,
                        'updated_by' => $actorId,
                        'period_id' => $periodRow['id'],
                    ]);
                    $this->writeAudit(
                        $actorId,
                        'mass_schedule_period',
                        (string) $periodRow['id'],
                        'closed',
                        ['validTo' => $existingEnd],
                        ['validTo' => $periodEndBefore],
                    );
                }
            }

            $periodInsert->execute([
                'id' => $periodId,
                'valid_from' => $validFrom,
                'valid_to' => $validTo,
                'copy_from_period_id' => $copyFromPeriodId,
                'created_by' => $actorId,
            ]);

            $insert = $this->connection->prepare(
                'INSERT INTO monaguillo_services '
                . '(id, monaguillo_id, service_id, period_id, weekday, service_time, '
                . 'service_name_snapshot, valid_from, valid_to, status, assigned_by, updated_by) '
                . 'VALUES (:id, :monaguillo_id, :service_id, :period_id, :weekday, :service_time, '
                . ':service_name, :valid_from, :valid_to, \'active\', :assigned_by, :updated_by)',
            );
            $copiedCount = 0;
            foreach ($schedulesByMember as $monaguilloId => $schedules) {
                foreach ($schedules as $schedule) {
                    $serviceName = $schedule['serviceName']
                        ?? $activeServices[$schedule['serviceId']]
                        ?? null;
                    if (!is_string($serviceName)) {
                        throw new ApiException('No se encontró el tipo de servicio seleccionado.', 422);
                    }
                    $insert->execute([
                        'id' => Uuid::v4(),
                        'monaguillo_id' => $monaguilloId,
                        'service_id' => $schedule['serviceId'],
                        'period_id' => $periodId,
                        'weekday' => $schedule['weekday'],
                        'service_time' => $schedule['serviceTime'] . ':00',
                        'service_name' => $serviceName,
                        'valid_from' => $validFrom,
                        'valid_to' => $validTo,
                        'assigned_by' => $actorId,
                        'updated_by' => $actorId,
                    ]);
                    if (!isset($overrides[$monaguilloId])) {
                        $copiedCount++;
                    }
                }
            }

            $this->writeAudit(
                $actorId,
                'mass_schedule_period',
                $periodId,
                'created',
                null,
                [
                    'validFrom' => $validFrom,
                    'validTo' => $validTo,
                    'copyFromPeriodId' => $copyFromPeriodId,
                    'assignmentCount' => array_sum(array_map('count', $schedulesByMember)),
                    'changedMonaguillos' => count($overrides),
                ],
            );

            return [
                'period' => $this->findPeriod($periodId),
                'copiedCount' => $copiedCount,
                'changedMonaguillos' => count($overrides),
            ];
        });
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{period: array<string, mixed>, assignments: list<array<string, mixed>>, changedMonaguillos: int}
     */
    public function updatePeriod(string $actorId, string $periodId, array $payload): array
    {
        $allowed = ['validFrom', 'validTo', 'changes'];
        if (array_diff(array_keys($payload), $allowed) !== []) {
            throw new ApiException('El periodo contiene campos no permitidos.', 422);
        }

        $validFrom = $this->requiredDate($payload['validFrom'] ?? null, 'El inicio de vigencia');
        $validTo = $this->optionalDate($payload['validTo'] ?? null, 'El fin de vigencia');
        if ($validTo !== null && $validTo < $validFrom) {
            throw new ApiException('El fin de vigencia no puede ser anterior al inicio.', 422);
        }

        $changes = $payload['changes'] ?? [];
        if (!is_array($changes) || !array_is_list($changes) || count($changes) > 500) {
            throw new ApiException('La lista de cambios del periodo no es válida.', 422);
        }

        return $this->transaction(function () use (
            $actorId,
            $periodId,
            $validFrom,
            $validTo,
            $changes,
        ): array {
            $period = $this->findPeriodRow($periodId, true);
            $periodRows = $this->connection->query(
                'SELECT id, valid_from, valid_to, copy_from_period_id '
                . 'FROM mass_schedule_periods ORDER BY valid_from ASC FOR UPDATE',
            )->fetchAll();

            foreach ($periodRows as $other) {
                if ((string) $other['id'] === $periodId) {
                    continue;
                }

                $otherFrom = (string) $other['valid_from'];
                $otherTo = $other['valid_to'] === null ? null : (string) $other['valid_to'];
                $overlaps = ($validTo === null || $otherFrom <= $validTo)
                    && ($otherTo === null || $otherTo >= $validFrom);
                if ($overlaps) {
                    throw new ApiException(
                        'Las fechas se cruzan con otro periodo. Ajusta el inicio o el fin para que no coincidan.',
                        409,
                    );
                }
                if (
                    (string) $other['copy_from_period_id'] === $periodId
                    && $otherFrom <= $validFrom
                ) {
                    throw new ApiException(
                        'Otro periodo usa este como referencia y debe comenzar después de él.',
                        409,
                    );
                }
            }

            $sourceId = $period['copy_from_period_id'] === null
                ? null
                : (string) $period['copy_from_period_id'];
            if ($sourceId !== null) {
                $source = $this->findPeriodRow($sourceId, true);
                if ((string) $source['valid_from'] >= $validFrom) {
                    throw new ApiException(
                        'El inicio debe ser posterior al periodo del que se copiaron los horarios.',
                        422,
                    );
                }
            }

            $activeMembers = [];
            foreach ($this->connection->query(
                "SELECT id FROM monaguillos WHERE status = 'active' ORDER BY id FOR UPDATE",
            )->fetchAll() as $row) {
                $activeMembers[(string) $row['id']] = true;
            }

            $activeServices = [];
            foreach ($this->connection->query(
                'SELECT id, name FROM services WHERE is_active = 1',
            )->fetchAll() as $row) {
                $activeServices[(string) $row['id']] = (string) $row['name'];
            }
            $allServices = [];
            foreach ($this->connection->query('SELECT id, name FROM services')->fetchAll() as $row) {
                $allServices[(string) $row['id']] = (string) $row['name'];
            }

            $entryQuery = $this->connection->prepare(
                'SELECT entries.id, entries.monaguillo_id, entries.service_id, '
                . 'COALESCE(entries.service_name_snapshot, services.name) AS service_name, '
                . 'entries.weekday, entries.service_time, entries.status '
                . 'FROM monaguillo_services AS entries '
                . 'JOIN services ON services.id = entries.service_id '
                . 'WHERE entries.period_id = :period_id '
                . 'ORDER BY entries.monaguillo_id, entries.id FOR UPDATE',
            );
            $entryQuery->execute(['period_id' => $periodId]);
            $entries = $entryQuery->fetchAll();
            $entriesByMember = [];
            foreach ($entries as $entry) {
                $entriesByMember[(string) $entry['monaguillo_id']][] = $entry;
            }

            $overrides = [];
            foreach ($changes as $change) {
                if (
                    !is_array($change)
                    || array_diff(array_keys($change), ['monaguilloId', 'schedules']) !== []
                    || !is_string($change['monaguilloId'] ?? null)
                    || !is_array($change['schedules'] ?? null)
                    || !array_is_list($change['schedules'])
                ) {
                    throw new ApiException('Uno de los cambios de monaguillo no es válido.', 422);
                }

                $monaguilloId = $change['monaguilloId'];
                $this->assertUuid($monaguilloId);
                if (!isset($activeMembers[$monaguilloId])) {
                    throw new ApiException('Solo se pueden modificar horarios de monaguillos activos.', 422);
                }
                if (array_key_exists($monaguilloId, $overrides)) {
                    throw new ApiException('Cada monaguillo debe aparecer una sola vez en los cambios.', 422);
                }

                $permittedServices = $activeServices;
                foreach ($entriesByMember[$monaguilloId] ?? [] as $entry) {
                    $serviceId = (string) $entry['service_id'];
                    if (isset($allServices[$serviceId])) {
                        $permittedServices[$serviceId] = (string) $entry['service_name'];
                    }
                }
                $overrides[$monaguilloId] = $this->validateScheduleList(
                    $change['schedules'],
                    $permittedServices,
                );
            }

            $beforeSchedules = [];
            foreach ($overrides as $monaguilloId => $_schedules) {
                $beforeSchedules[$monaguilloId] = array_map(
                    static fn (array $entry): array => [
                        'serviceId' => (string) $entry['service_id'],
                        'weekday' => $entry['weekday'] === null ? null : (int) $entry['weekday'],
                        'serviceTime' => $entry['service_time'] === null
                            ? null
                            : substr((string) $entry['service_time'], 0, 5),
                        'status' => (string) $entry['status'],
                    ],
                    $entriesByMember[$monaguilloId] ?? [],
                );
            }

            $updatePeriod = $this->connection->prepare(
                'UPDATE mass_schedule_periods SET valid_from = :valid_from, valid_to = :valid_to '
                . 'WHERE id = :id',
            );
            $updatePeriod->execute([
                'id' => $periodId,
                'valid_from' => $validFrom,
                'valid_to' => $validTo,
            ]);
            $updateEntryDates = $this->connection->prepare(
                'UPDATE monaguillo_services SET valid_from = :valid_from, valid_to = :valid_to, '
                . 'updated_by = :updated_by WHERE period_id = :period_id',
            );
            $updateEntryDates->execute([
                'period_id' => $periodId,
                'valid_from' => $validFrom,
                'valid_to' => $validTo,
                'updated_by' => $actorId,
            ]);

            $deactivateEntries = $this->connection->prepare(
                "UPDATE monaguillo_services SET status = 'inactive', updated_by = :updated_by "
                . 'WHERE period_id = :period_id AND monaguillo_id = :monaguillo_id '
                . "AND status = 'active'",
            );
            $reactivateEntry = $this->connection->prepare(
                "UPDATE monaguillo_services SET status = 'active', valid_from = :valid_from, "
                . 'valid_to = :valid_to, updated_by = :updated_by WHERE id = :id',
            );
            $insertEntry = $this->connection->prepare(
                'INSERT INTO monaguillo_services '
                . '(id, monaguillo_id, service_id, period_id, weekday, service_time, '
                . 'service_name_snapshot, valid_from, valid_to, status, assigned_by, updated_by) '
                . "VALUES (:id, :monaguillo_id, :service_id, :period_id, :weekday, :service_time, "
                . ':service_name, :valid_from, :valid_to, \'active\', :assigned_by, :updated_by)',
            );
            foreach ($overrides as $monaguilloId => $schedules) {
                $deactivateEntries->execute([
                    'period_id' => $periodId,
                    'monaguillo_id' => $monaguilloId,
                    'updated_by' => $actorId,
                ]);
                $availableEntries = [];
                foreach ($entriesByMember[$monaguilloId] ?? [] as $entry) {
                    if ($entry['weekday'] === null || $entry['service_time'] === null) {
                        continue;
                    }
                    $key = (string) $entry['service_id'] . '|'
                        . (int) $entry['weekday'] . '|'
                        . substr((string) $entry['service_time'], 0, 5);
                    $availableEntries[$key] = $entry;
                }

                foreach ($schedules as $schedule) {
                    $key = $schedule['serviceId'] . '|'
                        . $schedule['weekday'] . '|'
                        . $schedule['serviceTime'];
                    if (isset($availableEntries[$key])) {
                        $reactivateEntry->execute([
                            'id' => $availableEntries[$key]['id'],
                            'valid_from' => $validFrom,
                            'valid_to' => $validTo,
                            'updated_by' => $actorId,
                        ]);
                    } else {
                        $insertEntry->execute([
                            'id' => Uuid::v4(),
                            'monaguillo_id' => $monaguilloId,
                            'service_id' => $schedule['serviceId'],
                            'period_id' => $periodId,
                            'weekday' => $schedule['weekday'],
                            'service_time' => $schedule['serviceTime'] . ':00',
                            'service_name' => $activeServices[$schedule['serviceId']]
                                ?? $allServices[$schedule['serviceId']]
                                ?? throw new ApiException('No se encontró el tipo de servicio seleccionado.', 422),
                            'valid_from' => $validFrom,
                            'valid_to' => $validTo,
                            'assigned_by' => $actorId,
                            'updated_by' => $actorId,
                        ]);
                    }
                }
            }

            $this->writeAudit(
                $actorId,
                'mass_schedule_period',
                $periodId,
                'updated',
                [
                    'validFrom' => (string) $period['valid_from'],
                    'validTo' => $period['valid_to'] === null ? null : (string) $period['valid_to'],
                    'affectedMonaguillos' => count($overrides),
                    'scheduleCount' => array_sum(array_map('count', $beforeSchedules)),
                ],
                [
                    'validFrom' => $validFrom,
                    'validTo' => $validTo,
                    'affectedMonaguillos' => count($overrides),
                    'scheduleCount' => array_sum(array_map('count', $overrides)),
                ],
            );

            $detail = $this->showPeriod($periodId);
            return [
                'period' => $detail['period'],
                'assignments' => $detail['assignments'],
                'changedMonaguillos' => count($overrides),
            ];
        });
    }

    /**
     * @return array{deleted: bool, id: string}
     */
    public function deletePeriod(string $actorId, string $periodId): array
    {
        return $this->transaction(function () use ($actorId, $periodId): array {
            $period = $this->findPeriodRow($periodId, true);
            $scheduleCount = $this->connection->prepare(
                'SELECT COUNT(*) FROM monaguillo_services WHERE period_id = :period_id',
            );
            $scheduleCount->execute(['period_id' => $periodId]);
            if ((int) $scheduleCount->fetchColumn() > 0) {
                throw new ApiException(
                    'No se puede eliminar este periodo porque conserva horarios. Edita sus fechas o sus horarios para mantener el historial.',
                    409,
                );
            }

            $dependentCount = $this->connection->prepare(
                'SELECT COUNT(*) FROM mass_schedule_periods WHERE copy_from_period_id = :period_id',
            );
            $dependentCount->execute(['period_id' => $periodId]);
            if ((int) $dependentCount->fetchColumn() > 0) {
                throw new ApiException(
                    'No se puede eliminar este periodo porque otro periodo lo usa como referencia.',
                    409,
                );
            }

            $before = [
                'validFrom' => (string) $period['valid_from'],
                'validTo' => $period['valid_to'] === null ? null : (string) $period['valid_to'],
                'copyFromPeriodId' => $period['copy_from_period_id'] === null
                    ? null
                    : (string) $period['copy_from_period_id'],
            ];
            $this->writeAudit(
                $actorId,
                'mass_schedule_period',
                $periodId,
                'deleted',
                $before,
                null,
            );
            $delete = $this->connection->prepare(
                'DELETE FROM mass_schedule_periods WHERE id = :id',
            );
            $delete->execute(['id' => $periodId]);

            return ['deleted' => true, 'id' => $periodId];
        });
    }

    /**
     * @return array{periods: list<array<string, mixed>>}
     */
    public function history(string $monaguilloId): array
    {
        $this->assertUuid($monaguilloId);
        $person = $this->connection->prepare('SELECT id FROM monaguillos WHERE id = :id');
        $person->execute(['id' => $monaguilloId]);
        if ($person->fetchColumn() === false) {
            throw new ApiException('No se encontró el expediente solicitado.', 404);
        }

        $statement = $this->connection->prepare(
            'SELECT periods.id AS period_id, periods.valid_from, periods.valid_to, '
            . 'periods.created_at AS period_created_at, entries.id AS entry_id, '
            . 'entries.service_id, COALESCE(entries.service_name_snapshot, services.name) AS service_name, '
            . 'entries.weekday, entries.service_time, entries.status '
            . 'FROM mass_schedule_periods AS periods '
            . 'JOIN monaguillo_services AS entries ON entries.period_id = periods.id '
            . 'JOIN services ON services.id = entries.service_id '
            . 'WHERE entries.monaguillo_id = :monaguillo_id '
            . 'ORDER BY periods.valid_from DESC, entries.weekday ASC, '
            . 'entries.service_time ASC, service_name ASC',
        );
        $statement->execute(['monaguillo_id' => $monaguilloId]);
        $periods = [];
        foreach ($statement->fetchAll() as $row) {
            $periodId = (string) $row['period_id'];
            if (!isset($periods[$periodId])) {
                $periods[$periodId] = [
                    'id' => $periodId,
                    'validFrom' => (string) $row['valid_from'],
                    'validTo' => $row['valid_to'] === null ? null : (string) $row['valid_to'],
                    'state' => $this->periodState(
                        (string) $row['valid_from'],
                        $row['valid_to'] === null ? null : (string) $row['valid_to'],
                    ),
                    'schedules' => [],
                ];
            }
            $periods[$periodId]['schedules'][] = [
                'id' => (string) $row['entry_id'],
                'serviceId' => (string) $row['service_id'],
                'serviceName' => (string) $row['service_name'],
                'weekday' => (int) $row['weekday'],
                'serviceTime' => substr((string) $row['service_time'], 0, 5),
                'status' => (string) $row['status'],
            ];
        }

        return ['periods' => array_values($periods)];
    }

    /**
     * @param list<array<string, mixed>> $schedules
     * @param array<string, string> $activeServices
     * @return list<array{serviceId: string, weekday: int, serviceTime: string}>
     */
    private function validateScheduleList(array $schedules, array $activeServices): array
    {
        if (count($schedules) > 20) {
            throw new ApiException('Cada monaguillo puede tener hasta 20 horarios por periodo.', 422);
        }

        $validated = [];
        $seen = [];
        foreach ($schedules as $schedule) {
            if (
                !is_array($schedule)
                || array_diff(array_keys($schedule), ['serviceId', 'weekday', 'serviceTime']) !== []
            ) {
                throw new ApiException('Uno de los horarios no es válido.', 422);
            }
            $serviceId = $schedule['serviceId'] ?? null;
            $weekday = $schedule['weekday'] ?? null;
            $time = $schedule['serviceTime'] ?? null;
            if (!is_string($serviceId)) {
                throw new ApiException('Selecciona un tipo de servicio válido.', 422);
            }
            $this->assertUuid($serviceId);
            if (!isset($activeServices[$serviceId])) {
                throw new ApiException('Selecciona un tipo de servicio activo.', 422);
            }
            if (!is_int($weekday) || $weekday < 1 || $weekday > 7) {
                throw new ApiException('El día de la semana debe estar entre lunes y domingo.', 422);
            }
            if (!is_string($time) || !$this->isValidTime($time)) {
                throw new ApiException('La hora debe usar el formato HH:MM.', 422);
            }
            $key = $serviceId . '|' . $weekday . '|' . $time;
            if (isset($seen[$key])) {
                throw new ApiException('No se pueden duplicar horarios iguales para un monaguillo.', 422);
            }
            $seen[$key] = true;
            $validated[] = [
                'serviceId' => $serviceId,
                'weekday' => $weekday,
                'serviceTime' => $time,
            ];
        }

        return $validated;
    }

    /**
     * @return array<string, mixed>
     */
    private function findService(string $serviceId, bool $forUpdate = false): array
    {
        $this->assertUuid($serviceId);
        $statement = $this->connection->prepare(
            'SELECT id, name, description, is_active, created_at, updated_at '
            . 'FROM services WHERE id = :id'
            . ($forUpdate ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['id' => $serviceId]);
        $row = $statement->fetch();
        if ($row === false) {
            throw new ApiException('No se encontró el tipo de servicio solicitado.', 404);
        }

        return $row;
    }

    /**
     * @return array<string, mixed>
     */
    private function findPeriod(string $periodId): array
    {
        return $this->formatPeriod($this->findPeriodRow($periodId));
    }

    /**
     * @return array<string, mixed>
     */
    private function findPeriodRow(string $periodId, bool $forUpdate = false): array
    {
        $this->assertUuid($periodId);
        $statement = $this->connection->prepare(
            'SELECT id, valid_from, valid_to, copy_from_period_id, created_at '
            . 'FROM mass_schedule_periods WHERE id = :id'
            . ($forUpdate ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['id' => $periodId]);
        $row = $statement->fetch();
        if ($row === false) {
            throw new ApiException('No se encontró el periodo de horarios solicitado.', 404);
        }

        return $row;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatService(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'name' => (string) $row['name'],
            'description' => $row['description'] === null ? null : (string) $row['description'],
            'isActive' => (bool) $row['is_active'],
            'createdAt' => (string) $row['created_at'],
            'updatedAt' => (string) $row['updated_at'],
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatPeriod(array $row): array
    {
        $validFrom = (string) $row['valid_from'];
        $validTo = $row['valid_to'] === null ? null : (string) $row['valid_to'];

        return [
            'id' => (string) $row['id'],
            'validFrom' => $validFrom,
            'validTo' => $validTo,
            'copyFromPeriodId' => $row['copy_from_period_id'] === null
                ? null
                : (string) $row['copy_from_period_id'],
            'state' => $this->periodState($validFrom, $validTo),
            'scheduleCount' => isset($row['schedule_count']) ? (int) $row['schedule_count'] : null,
            'monaguilloCount' => isset($row['monaguillo_count']) ? (int) $row['monaguillo_count'] : null,
            'createdAt' => (string) $row['created_at'],
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatAssignment(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'monaguilloId' => (string) $row['monaguillo_id'],
            'fullName' => (string) $row['full_name'],
            'monaguilloIsActive' => $row['monaguillo_status'] === 'active',
            'serviceId' => (string) $row['service_id'],
            'serviceName' => (string) $row['service_name'],
            'weekday' => $row['weekday'] === null ? null : (int) $row['weekday'],
            'serviceTime' => $row['service_time'] === null
                ? null
                : substr((string) $row['service_time'], 0, 5),
            'status' => (string) $row['status'],
        ];
    }

    /**
     * @return list<array{id: string, fullName: string}>
     */
    private function unassignedMonaguillos(?string $periodId): array
    {
        $parameters = [];
        $exclude = '';
        if ($periodId !== null) {
            $exclude = 'AND NOT EXISTS (SELECT 1 FROM monaguillo_services AS entries '
                . 'WHERE entries.period_id = :period_id AND entries.monaguillo_id = monaguillos.id '
                . 'AND entries.status = \'active\')';
            $parameters['period_id'] = $periodId;
        }
        $statement = $this->connection->prepare(
            "SELECT monaguillos.id, monaguillos.full_name FROM monaguillos "
            . "WHERE monaguillos.status = 'active' " . $exclude
            . ' ORDER BY monaguillos.last_name ASC, monaguillos.first_name ASC, '
            . 'monaguillos.full_name ASC, monaguillos.id ASC',
        );
        $statement->execute($parameters);

        return array_map(static fn (array $row): array => [
            'id' => (string) $row['id'],
            'fullName' => (string) $row['full_name'],
        ], $statement->fetchAll());
    }

    private function periodState(string $validFrom, ?string $validTo): string
    {
        $today = date('Y-m-d');
        if ($validFrom > $today) {
            return 'upcoming';
        }
        if ($validTo === null || $validTo >= $today) {
            return 'current';
        }

        return 'historical';
    }

    private function requiredText(mixed $value, string $label, int $maximum): string
    {
        if (!is_string($value)) {
            throw new ApiException($label . ' es obligatorio.', 422);
        }
        $value = trim($value);
        if ($value === '' || $this->invalidText($value) || $this->textLength($value) > $maximum) {
            throw new ApiException($label . ' no es válido o supera la longitud permitida.', 422);
        }

        return $value;
    }

    private function optionalText(mixed $value, int $maximum): ?string
    {
        if ($value === null) {
            return null;
        }
        if (!is_string($value)) {
            throw new ApiException('La descripción no es válida.', 422);
        }
        $value = trim($value);
        if ($value === '') {
            return null;
        }
        if ($this->invalidText($value, true) || $this->textLength($value) > $maximum) {
            throw new ApiException('La descripción no es válida o supera la longitud permitida.', 422);
        }

        return $value;
    }

    private function booleanValue(mixed $value, string $label): bool
    {
        if (!is_bool($value)) {
            throw new ApiException($label . ' debe ser verdadero o falso.', 422);
        }

        return $value;
    }

    private function requiredDate(mixed $value, string $label): string
    {
        $date = $this->optionalDate($value, $label);
        if ($date === null) {
            throw new ApiException($label . ' es obligatorio.', 422);
        }

        return $date;
    }

    private function optionalDate(mixed $value, string $label): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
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

    private function isValidTime(string $value): bool
    {
        return preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $value) === 1;
    }

    private function invalidText(string $value, bool $allowLineBreaks = false): bool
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
        if (!preg_match(
            '/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i',
            $value,
        )) {
            throw new ApiException('El identificador no es válido.', 422);
        }
    }

    private function writeAudit(
        string $actorId,
        string $entityType,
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
            'module' => 'mass_schedules',
            'action' => $action,
            'entity_type' => $entityType,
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
