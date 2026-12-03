<?php

declare(strict_types=1);

namespace App\Infrastructure\Monaguillos;

use App\Http\ApiException;
use App\Support\Uuid;
use DateTimeImmutable;
use PDO;
use Throwable;

final class MonaguilloAdministration
{
    public function __construct(
        private readonly PDO $connection,
        private readonly MonaguilloPhotoStorage $photos,
    ) {
    }

    /**
     * @return array{items: list<array<string, mixed>>, pagination: array{page: int, perPage: int, total: int, pageCount: int}}
     */
    public function listRecords(
        string $search,
        string $status,
        int $page,
        int $perPage,
    ): array {
        $search = trim($search);

        if ($this->textLength($search) > 100) {
            throw new ApiException('La búsqueda no puede superar 100 caracteres.', 422);
        }

        if (!in_array($status, ['all', 'active', 'inactive'], true)) {
            throw new ApiException('El filtro de estado no es válido.', 422);
        }

        if ($page < 1 || $page > 1000000 || $perPage < 5 || $perPage > 100) {
            throw new ApiException('Los parámetros de paginación no son válidos.', 422);
        }

        $conditions = [];
        $parameters = [];

        if ($status !== 'all') {
            $conditions[] = 'status = :status';
            $parameters['status'] = $status;
        }

        if ($search !== '') {
            $escapedSearch = strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']);
            $conditions[] = "full_name LIKE :search ESCAPE '!'";
            $parameters['search'] = '%' . $escapedSearch . '%';
        }

        $where = $conditions === [] ? '' : ' WHERE ' . implode(' AND ', $conditions);
        $countStatement = $this->connection->prepare(
            'SELECT COUNT(*) FROM monaguillos' . $where,
        );
        $countStatement->execute($parameters);
        $total = (int) $countStatement->fetchColumn();

        $statement = $this->connection->prepare(
            'SELECT id, full_name, first_name, last_name, status, entry_date, '
            . 'created_at, updated_at FROM monaguillos'
            . $where
            . ' ORDER BY last_name ASC, first_name ASC, full_name ASC, id ASC'
            . ' LIMIT :limit OFFSET :offset',
        );

        foreach ($parameters as $name => $value) {
            $statement->bindValue(':' . $name, $value, PDO::PARAM_STR);
        }
        $statement->bindValue(':limit', $perPage, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $perPage, PDO::PARAM_INT);
        $statement->execute();

        $items = array_map(
            fn (array $row): array => $this->formatListItem($row),
            $statement->fetchAll(),
        );

        return [
            'items' => $items,
            'pagination' => [
                'page' => $page,
                'perPage' => $perPage,
                'total' => $total,
                'pageCount' => max(1, (int) ceil($total / $perPage)),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function find(string $id, bool $includeContact, bool $includePhoto): array
    {
        $row = $this->findRow($id);

        return $this->formatProfile($row, $includeContact, $includePhoto);
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function create(string $actorId, array $payload): string
    {
        $this->assertKnownFields($payload);
        $profile = $this->validateCreatePayload($payload);
        $id = Uuid::v4();

        $this->transaction(function () use ($actorId, $id, $profile): void {
            $statement = $this->connection->prepare(
                'INSERT INTO monaguillos '
                . '(id, full_name, first_name, last_name, birth_date, entry_date, '
                . 'guardian_name, guardian_phone, notes, status) '
                . 'VALUES (:id, :full_name, :first_name, :last_name, :birth_date, '
                . ':entry_date, :guardian_name, :guardian_phone, :notes, :status)',
            );
            $statement->execute([
                'id' => $id,
                'full_name' => $profile['firstName'] . ' ' . $profile['lastName'],
                'first_name' => $profile['firstName'],
                'last_name' => $profile['lastName'],
                'birth_date' => $profile['birthDate'],
                'entry_date' => $profile['entryDate'],
                'guardian_name' => $profile['guardianName'],
                'guardian_phone' => $profile['guardianPhone'],
                'notes' => $profile['notes'],
                'status' => 'active',
            ]);

            $this->writeAudit(
                $actorId,
                $id,
                'created',
                null,
                ['fields' => array_keys($profile), 'status' => 'active'],
            );
        });

        return $id;
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function update(string $actorId, string $id, array $payload): void
    {
        $this->assertKnownFields($payload);
        $this->assertUuid($id);

        $this->transaction(function () use ($actorId, $id, $payload): void {
            $current = $this->findRow($id, true);
            $changes = $this->validateUpdatePayload($payload, $current);
            $currentValues = [
                'firstName' => $current['first_name'] === null
                    ? (string) $current['full_name']
                    : (string) $current['first_name'],
                'lastName' => $current['last_name'] === null
                    ? null
                    : (string) $current['last_name'],
                'birthDate' => $current['birth_date'] === null
                    ? null
                    : (string) $current['birth_date'],
                'entryDate' => $current['entry_date'] === null
                    ? null
                    : (string) $current['entry_date'],
                'guardianName' => $current['guardian_name'] === null
                    ? null
                    : (string) $current['guardian_name'],
                'guardianPhone' => $current['guardian_phone'] === null
                    ? null
                    : (string) $current['guardian_phone'],
                'notes' => $current['notes'] === null ? null : (string) $current['notes'],
            ];
            $changedFields = [];

            foreach ($changes as $field => $value) {
                if ($currentValues[$field] !== $value) {
                    $changedFields[] = $field;
                }
            }

            if ($changedFields === []) {
                return;
            }

            $fullName = $changes['firstName'] . ' ' . $changes['lastName'];
            $statement = $this->connection->prepare(
                'UPDATE monaguillos SET full_name = :full_name, first_name = :first_name, '
                . 'last_name = :last_name, birth_date = :birth_date, entry_date = :entry_date, '
                . 'guardian_name = :guardian_name, guardian_phone = :guardian_phone, notes = :notes '
                . 'WHERE id = :id',
            );
            $statement->execute([
                'id' => $id,
                'full_name' => $fullName,
                'first_name' => $changes['firstName'],
                'last_name' => $changes['lastName'],
                'birth_date' => $changes['birthDate'],
                'entry_date' => $changes['entryDate'],
                'guardian_name' => $changes['guardianName'],
                'guardian_phone' => $changes['guardianPhone'],
                'notes' => $changes['notes'],
            ]);

            $this->writeAudit(
                $actorId,
                $id,
                'updated',
                ['changed_fields' => $changedFields],
                ['changed_fields' => $changedFields],
            );
        });
    }

    public function setActive(string $actorId, string $id, bool $isActive): void
    {
        $this->assertUuid($id);
        $nextStatus = $isActive ? 'active' : 'inactive';

        $this->transaction(function () use ($actorId, $id, $isActive, $nextStatus): void {
            $current = $this->findRow($id, true);

            if ($current['status'] === $nextStatus) {
                return;
            }

            $statement = $this->connection->prepare(
                'UPDATE monaguillos SET status = :status WHERE id = :id',
            );
            $statement->execute(['id' => $id, 'status' => $nextStatus]);
            $this->writeAudit(
                $actorId,
                $id,
                $isActive ? 'activated' : 'deactivated',
                ['isActive' => !$isActive],
                ['isActive' => $isActive],
            );
        });
    }

    /**
     * @param array<string, mixed> $upload
     * @return array{cleanupWarning: bool}
     */
    public function uploadPhoto(string $actorId, string $id, array $upload): array
    {
        $this->assertUuid($id);
        $photo = $this->photos->store($upload);
        $oldPhotoKey = null;

        try {
            $this->transaction(function () use ($actorId, $id, $photo, &$oldPhotoKey): void {
                $current = $this->findRow($id, true);
                $oldPhotoKey = $current['photo_key'] === null
                    ? null
                    : (string) $current['photo_key'];

                $statement = $this->connection->prepare(
                    'UPDATE monaguillos SET photo_key = :photo_key, photo_mime = :photo_mime '
                    . 'WHERE id = :id',
                );
                $statement->execute([
                    'id' => $id,
                    'photo_key' => $photo['key'],
                    'photo_mime' => $photo['mime'],
                ]);
                $this->writeAudit(
                    $actorId,
                    $id,
                    'photo_updated',
                    ['hasPhoto' => $oldPhotoKey !== null],
                    ['hasPhoto' => true],
                );
            });
        } catch (Throwable $exception) {
            if (!$this->photos->delete($photo['key'])) {
                error_log('Unable to remove a temporary monaguillo photo after a failed update.');
            }

            throw $exception;
        }

        return ['cleanupWarning' => $oldPhotoKey !== null && !$this->photos->delete($oldPhotoKey)];
    }

    /**
     * @return array{cleanupWarning: bool}
     */
    public function removePhoto(string $actorId, string $id): array
    {
        $this->assertUuid($id);
        $oldPhotoKey = null;

        $this->transaction(function () use ($actorId, $id, &$oldPhotoKey): void {
            $current = $this->findRow($id, true);
            $oldPhotoKey = $current['photo_key'] === null
                ? null
                : (string) $current['photo_key'];

            if ($oldPhotoKey === null) {
                return;
            }

            $statement = $this->connection->prepare(
                'UPDATE monaguillos SET photo_key = NULL, photo_mime = NULL WHERE id = :id',
            );
            $statement->execute(['id' => $id]);
            $this->writeAudit(
                $actorId,
                $id,
                'photo_removed',
                ['hasPhoto' => true],
                ['hasPhoto' => false],
            );
        });

        return [
            'cleanupWarning' => $oldPhotoKey !== null && !$this->photos->delete($oldPhotoKey),
        ];
    }

    /**
     * @return array{content: string, mime: string}
     */
    public function readPhoto(string $id): array
    {
        $row = $this->findRow($id);

        if ($row['photo_key'] === null || $row['photo_mime'] === null) {
            throw new ApiException('La fotografía no está disponible.', 404);
        }

        $photo = $this->photos->read(
            (string) $row['photo_key'],
            (string) $row['photo_mime'],
        );

        if ($photo === null) {
            throw new ApiException('La fotografía no está disponible.', 404);
        }

        return $photo;
    }

    /**
     * @return array<string, mixed>
     */
    private function findRow(string $id, bool $forUpdate = false): array
    {
        $this->assertUuid($id);
        $statement = $this->connection->prepare(
            'SELECT id, full_name, first_name, last_name, birth_date, entry_date, '
            . 'guardian_name, guardian_phone, notes, status, photo_key, photo_mime, '
            . 'created_at, updated_at FROM monaguillos WHERE id = :id'
            . ($forUpdate ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['id' => $id]);
        $row = $statement->fetch();

        if ($row === false) {
            throw new ApiException('No se encontró el expediente solicitado.', 404);
        }

        return $row;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatListItem(array $row): array
    {
        $firstName = $row['first_name'] === null
            ? (string) $row['full_name']
            : (string) $row['first_name'];

        return [
            'id' => (string) $row['id'],
            'firstName' => $firstName,
            'lastName' => $row['last_name'] === null ? '' : (string) $row['last_name'],
            'fullName' => (string) $row['full_name'],
            'isActive' => $row['status'] === 'active',
            'entryDate' => $row['entry_date'],
            'createdAt' => (string) $row['created_at'],
            'updatedAt' => (string) $row['updated_at'],
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function formatProfile(
        array $row,
        bool $includeContact,
        bool $includePhoto,
    ): array {
        $profile = [
            'id' => (string) $row['id'],
            'firstName' => $row['first_name'] === null
                ? (string) $row['full_name']
                : (string) $row['first_name'],
            'lastName' => $row['last_name'] === null ? '' : (string) $row['last_name'],
            'fullName' => (string) $row['full_name'],
            'birthDate' => $row['birth_date'],
            'entryDate' => $row['entry_date'],
            'isActive' => $row['status'] === 'active',
            'notes' => $row['notes'],
            'photoUrl' => $includePhoto && $row['photo_key'] !== null
                ? '/api/monaguillos/' . rawurlencode((string) $row['id']) . '/photo'
                : null,
            'createdAt' => (string) $row['created_at'],
            'updatedAt' => (string) $row['updated_at'],
        ];

        if ($includeContact) {
            $profile['guardianName'] = $row['guardian_name'];
            $profile['guardianPhone'] = $row['guardian_phone'];
        }

        return $profile;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{firstName: string, lastName: string, birthDate: ?string, entryDate: string, guardianName: ?string, guardianPhone: ?string, notes: ?string}
     */
    private function validateCreatePayload(array $payload): array
    {
        $firstName = $this->requiredText($payload['firstName'] ?? null, 'Nombre(s)', 100);
        $lastName = $this->requiredText($payload['lastName'] ?? null, 'Apellidos', 100);
        $this->validateFullName($firstName, $lastName);

        return [
            'firstName' => $firstName,
            'lastName' => $lastName,
            'birthDate' => $this->optionalDate($payload['birthDate'] ?? null, 'Fecha de nacimiento'),
            'entryDate' => $this->requiredDate($payload['entryDate'] ?? null, 'Fecha de ingreso'),
            'guardianName' => $this->optionalText(
                $payload['guardianName'] ?? null,
                'Nombre del tutor',
                160,
            ),
            'guardianPhone' => $this->optionalPhone($payload['guardianPhone'] ?? null),
            'notes' => $this->optionalText($payload['notes'] ?? null, 'Observaciones', 2000, true),
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $current
     * @return array{firstName: string, lastName: string, birthDate: ?string, entryDate: string, guardianName: ?string, guardianPhone: ?string, notes: ?string}
     */
    private function validateUpdatePayload(array $payload, array $current): array
    {
        $changes = [
            'firstName' => array_key_exists('firstName', $payload)
                ? $this->requiredText($payload['firstName'], 'Nombre(s)', 100)
                : $this->requiredText(
                    $current['first_name'] === null
                        ? $current['full_name']
                        : $current['first_name'],
                    'Nombre(s)',
                    100,
                ),
            'lastName' => array_key_exists('lastName', $payload)
                ? $this->requiredText($payload['lastName'], 'Apellidos', 100)
                : $this->requiredText($current['last_name'], 'Apellidos', 100),
            'birthDate' => array_key_exists('birthDate', $payload)
                ? $this->optionalDate($payload['birthDate'], 'Fecha de nacimiento')
                : ($current['birth_date'] === null ? null : (string) $current['birth_date']),
            'entryDate' => array_key_exists('entryDate', $payload)
                ? $this->requiredDate($payload['entryDate'], 'Fecha de ingreso')
                : $this->requiredDate($current['entry_date'], 'Fecha de ingreso'),
            'guardianName' => array_key_exists('guardianName', $payload)
                ? $this->optionalText($payload['guardianName'], 'Nombre del tutor', 160)
                : ($current['guardian_name'] === null ? null : (string) $current['guardian_name']),
            'guardianPhone' => array_key_exists('guardianPhone', $payload)
                ? $this->optionalPhone($payload['guardianPhone'])
                : ($current['guardian_phone'] === null ? null : (string) $current['guardian_phone']),
            'notes' => array_key_exists('notes', $payload)
                ? $this->optionalText($payload['notes'], 'Observaciones', 2000, true)
                : ($current['notes'] === null ? null : (string) $current['notes']),
        ];

        $this->validateFullName($changes['firstName'], $changes['lastName']);

        return $changes;
    }

    /**
     * @param array<string, mixed> $payload
     */
    private function assertKnownFields(array $payload): void
    {
        $allowed = [
            'firstName',
            'lastName',
            'birthDate',
            'entryDate',
            'guardianName',
            'guardianPhone',
            'notes',
        ];

        if (array_diff(array_keys($payload), $allowed) !== []) {
            throw new ApiException('El expediente contiene campos no permitidos.', 422);
        }
    }

    private function requiredText(mixed $value, string $label, int $maximum): string
    {
        if (!is_string($value)) {
            throw new ApiException($label . ' es obligatorio.', 422);
        }

        $value = trim($value);

        if ($value === '' || $this->hasInvalidText($value) || $this->textLength($value) > $maximum) {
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

    private function optionalPhone(mixed $value): ?string
    {
        $phone = $this->optionalText($value, 'Teléfono del tutor', 40);

        if ($phone !== null && !preg_match('/^[0-9+().xX#\s-]+$/u', $phone)) {
            throw new ApiException('El teléfono del tutor contiene caracteres no válidos.', 422);
        }

        return $phone;
    }

    private function requiredDate(mixed $value, string $label): string
    {
        $date = $this->optionalDate($value, $label);

        if ($date === null) {
            throw new ApiException($label . ' es obligatoria.', 422);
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

    private function validateFullName(string $firstName, string $lastName): void
    {
        if ($this->textLength($firstName . ' ' . $lastName) > 200) {
            throw new ApiException('El nombre completo supera la longitud permitida.', 422);
        }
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

    private function writeAudit(
        string $actorId,
        string $entityId,
        string $action,
        ?array $before,
        ?array $after,
    ): void {
        $statement = $this->connection->prepare(
            'INSERT INTO audit_log '
            . '(id, actor_user_id, action, entity_type, entity_id, before_data, after_data) '
            . 'VALUES (:id, :actor_id, :action, :entity_type, :entity_id, :before_data, :after_data)',
        );
        $statement->execute([
            'id' => Uuid::v4(),
            'actor_id' => $actorId,
            'action' => $action,
            'entity_type' => 'monaguillo',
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

    private function assertUuid(string $value): void
    {
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $value)) {
            throw new ApiException('El identificador no es válido.', 422);
        }
    }

}
