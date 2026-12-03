<?php

declare(strict_types=1);

namespace App\Http;

use JsonException;

final class Request
{
    /**
     * @return array<string, mixed>
     */
    public static function jsonBody(): array
    {
        $contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));

        if ($contentType !== 'application/json') {
            throw new ApiException('Expected a JSON request body.', 415);
        }

        $body = file_get_contents('php://input');

        if ($body === false || strlen($body) > 16384) {
            throw new ApiException('Request body is invalid or too large.', 413);
        }

        try {
            $payload = json_decode($body, true, 32, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new ApiException('Request body must contain valid JSON.', 400);
        }

        if (!is_array($payload) || array_is_list($payload)) {
            throw new ApiException('Request body must be a JSON object.', 400);
        }

        return $payload;
    }
}
