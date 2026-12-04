<?php

declare(strict_types=1);

namespace App\Infrastructure;

use App\Http\ApiException;
use DateTimeImmutable;
use PDO;

final class AuditLogAdministration
{
    private const MODULES = [
        'monaguillos',
        'attendance',
        'evaluations',
        'celebrations',
        'mass_schedules',
        'users',
        'settings',
        'backups',
        'system',
    ];

    public function __construct(private readonly PDO $connection)
    {
    }

    /**
     * @param array<string, mixed> $filters
     * @return array{
     *     items: list<array{
     *         id: string,
     *         actorUserId: ?string,
     *         actorUsername: string,
     *         module: string,
     *         action: string,
     *         entityType: string,
     *         entityId: string,
     *         occurredAt: string,
     *         result: string,
     *         contextSummary: string
     *     }>,
     *     pagination: array{page: int, perPage: int, total: int, pageCount: int},
     *     filters: array{
     *         actions: list<string>,
     *         users: list<array{id: string, username: string}>
     *     }
     * }
     */
    public function list(array $filters): array
    {
        $page = $this->positiveInteger($filters['page'] ?? 1, 'página', 1000000);
        $perPage = $this->positiveInteger($filters['perPage'] ?? 25, 'tamaño de página', 100);
        $module = $this->optionalString($filters['module'] ?? null, 'módulo');
        $action = $this->optionalString($filters['action'] ?? null, 'acción');
        $userId = $this->optionalString($filters['userId'] ?? null, 'usuario');
        $dateFrom = $this->optionalDate($filters['dateFrom'] ?? null, 'fecha inicial');
        $dateTo = $this->optionalDate($filters['dateTo'] ?? null, 'fecha final');

        if ($module !== null && !in_array($module, self::MODULES, true)) {
            throw new ApiException('El módulo seleccionado no es válido.', 422);
        }
        if ($action !== null && preg_match('/^[A-Za-z0-9._-]{1,100}$/', $action) !== 1) {
            throw new ApiException('La acción seleccionada no es válida.', 422);
        }
        if (
            $userId !== null
            && preg_match(
                '/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i',
                $userId,
            ) !== 1
        ) {
            throw new ApiException('El usuario seleccionado no es válido.', 422);
        }
        if ($dateFrom !== null && $dateTo !== null && $dateFrom > $dateTo) {
            throw new ApiException('La fecha inicial no puede ser posterior a la fecha final.', 422);
        }

        $conditions = [];
        $parameters = [];
        if ($module !== null) {
            $conditions[] = 'audit.module = :module';
            $parameters['module'] = $module;
        }
        if ($action !== null) {
            $conditions[] = 'audit.action = :action';
            $parameters['action'] = $action;
        }
        if ($userId !== null) {
            $conditions[] = 'audit.actor_user_id = :user_id';
            $parameters['user_id'] = $userId;
        }
        if ($dateFrom !== null) {
            $conditions[] = 'audit.occurred_at >= :date_from';
            $parameters['date_from'] = $dateFrom . ' 00:00:00';
        }
        if ($dateTo !== null) {
            $conditions[] = 'audit.occurred_at <= :date_to';
            $parameters['date_to'] = $dateTo . ' 23:59:59';
        }
        $where = $conditions === [] ? '' : ' WHERE ' . implode(' AND ', $conditions);

        $count = $this->connection->prepare(
            'SELECT COUNT(*) FROM audit_log audit' . $where,
        );
        $count->execute($parameters);
        $total = (int) $count->fetchColumn();

        $statement = $this->connection->prepare(
            'SELECT audit.id, audit.actor_user_id, '
            . 'COALESCE(users.username, \'Sin usuario asociado\') AS actor_username, '
            . 'audit.module, audit.action, audit.entity_type, audit.entity_id, '
            . 'audit.occurred_at, audit.result, '
            . 'CASE WHEN audit.before_data IS NULL AND audit.after_data IS NULL '
            . 'THEN 0 ELSE 1 END AS has_context '
            . 'FROM audit_log audit '
            . 'LEFT JOIN users ON users.id = audit.actor_user_id'
            . $where
            . ' ORDER BY audit.occurred_at DESC, audit.id DESC LIMIT :limit OFFSET :offset',
        );
        foreach ($parameters as $name => $value) {
            $statement->bindValue(':' . $name, $value, PDO::PARAM_STR);
        }
        $statement->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $perPage, PDO::PARAM_INT);
        $statement->execute();

        $items = array_map(
            fn (array $row): array => [
                'id' => (string) $row['id'],
                'actorUserId' => $row['actor_user_id'] === null
                    ? null
                    : (string) $row['actor_user_id'],
                'actorUsername' => (string) $row['actor_username'],
                'module' => (string) $row['module'],
                'action' => (string) $row['action'],
                'entityType' => (string) $row['entity_type'],
                'entityId' => (string) $row['entity_id'],
                'occurredAt' => (string) $row['occurred_at'],
                'result' => (string) $row['result'],
                'contextSummary' => $this->contextSummary($row),
            ],
            $statement->fetchAll(PDO::FETCH_ASSOC),
        );

        $actions = $this->connection->query(
            'SELECT DISTINCT action FROM audit_log ORDER BY action',
        )->fetchAll(PDO::FETCH_COLUMN);
        $users = $this->connection->query(
            'SELECT DISTINCT users.id, users.username '
            . 'FROM audit_log JOIN users ON users.id = audit_log.actor_user_id '
            . 'ORDER BY users.username',
        )->fetchAll(PDO::FETCH_ASSOC);

        return [
            'items' => $items,
            'pagination' => [
                'page' => $page,
                'perPage' => $perPage,
                'total' => $total,
                'pageCount' => max(1, (int) ceil($total / $perPage)),
            ],
            'filters' => [
                'actions' => array_map('strval', $actions),
                'users' => array_map(
                    static fn (array $user): array => [
                        'id' => (string) $user['id'],
                        'username' => (string) $user['username'],
                    ],
                    $users,
                ),
            ],
        ];
    }

    private function positiveInteger(mixed $value, string $label, int $maximum): int
    {
        if (!is_int($value) && !is_string($value)) {
            throw new ApiException('El valor de ' . $label . ' no es válido.', 422);
        }

        $parsed = filter_var($value, FILTER_VALIDATE_INT);
        if ($parsed === false || $parsed < 1 || $parsed > $maximum) {
            throw new ApiException('El valor de ' . $label . ' no es válido.', 422);
        }

        return $parsed;
    }

    private function optionalString(mixed $value, string $label): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (!is_string($value)) {
            throw new ApiException('El filtro de ' . $label . ' no es válido.', 422);
        }

        return $value;
    }

    private function optionalDate(mixed $value, string $label): ?string
    {
        $date = $this->optionalString($value, $label);
        if ($date === null) {
            return null;
        }

        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        $errors = DateTimeImmutable::getLastErrors();
        if (
            $parsed === false
            || ($errors !== false && ($errors['warning_count'] > 0 || $errors['error_count'] > 0))
            || $parsed->format('Y-m-d') !== $date
        ) {
            throw new ApiException('La ' . $label . ' no es válida.', 422);
        }

        return $date;
    }

    /**
     * @param array<string, mixed> $row
     */
    private function contextSummary(array $row): string
    {
        $module = (string) $row['module'];
        $action = (string) $row['action'];
        $entityType = (string) $row['entity_type'];

        if ($module === 'settings' && $action === 'coordination_name_updated') {
            return 'Se modificó el nombre institucional; el valor no se muestra en el historial.';
        }
        if ($module === 'backups' && str_starts_with($action, 'backup.')) {
            return match ($action) {
                'backup.created' => 'Se creó un respaldo verificado de la base y las fotografías.',
                'backup.downloaded' => 'Se solicitó la descarga de un respaldo verificado.',
                'backup.deleted' => 'Se eliminó un respaldo del almacenamiento privado.',
                'backup.restore_recorded' => 'Se registró la confirmación del procedimiento manual; la aplicación no verificó la restauración.',
                default => 'Se realizó una acción de respaldo.',
            };
        }
        if ($module === 'users' && $action === 'user.updated') {
            return 'Se modificó el rol o el estado de la cuenta.';
        }
        if ($module === 'users' && $action === 'user.password_reset') {
            return 'Se restableció la contraseña; no se conserva su contenido.';
        }
        if ($module === 'attendance' && $action === 'attendance_record_updated') {
            return 'Se modificó la marca; las observaciones no se muestran.';
        }
        if ($module === 'evaluations' && $action === 'evaluation_result_saved') {
            return 'Se actualizó un resultado individual; las respuestas y observaciones no se muestran.';
        }
        if (
            $module === 'mass_schedules'
            && $entityType === 'mass_schedule_period'
            && $action === 'updated'
        ) {
            return 'Se modificaron las fechas o los horarios del periodo; los datos personales no se muestran.';
        }
        if (
            $module === 'mass_schedules'
            && $entityType === 'mass_schedule_period'
            && $action === 'closed'
        ) {
            return 'Se cerró la vigencia del periodo.';
        }
        if (
            $module === 'mass_schedules'
            && $entityType === 'mass_schedule_period'
            && $action === 'deleted'
        ) {
            return 'Se eliminó un periodo que no conservaba horarios asignados.';
        }
        if (
            $module === 'celebrations'
            && str_starts_with($action, 'celebration_assignment_')
        ) {
            return 'Se modificó una asignación; los datos personales no se muestran.';
        }
        if ((int) $row['has_context'] === 1) {
            return 'Se conserva el contexto mínimo; los valores privados no se muestran.';
        }

        return 'La acción se completó sin guardar detalles adicionales.';
    }
}
