<?php

declare(strict_types=1);

namespace App\Http;

final class Router
{
    /**
     * @var list<array{
     *     method: string,
     *     path: string,
     *     pattern: string,
     *     parameters: list<string>,
     *     handler: callable(array<string, string>): void
     * }>
     */
    private array $routes = [];

    /**
     * @param callable(array<string, string>): void $handler
     */
    public function get(string $path, callable $handler): void
    {
        $this->add('GET', $path, $handler);
    }

    /**
     * @param callable(array<string, string>): void $handler
     */
    public function post(string $path, callable $handler): void
    {
        $this->add('POST', $path, $handler);
    }

    /**
     * @param callable(array<string, string>): void $handler
     */
    public function delete(string $path, callable $handler): void
    {
        $this->add('DELETE', $path, $handler);
    }

    /**
     * @param callable(array<string, string>): void $handler
     */
    public function patch(string $path, callable $handler): void
    {
        $this->add('PATCH', $path, $handler);
    }

    public function dispatch(string $method, string $uri): void
    {
        $path = parse_url($uri, PHP_URL_PATH);

        if (!is_string($path)) {
            JsonResponse::error('Invalid request path', 400);
            return;
        }

        $path = rtrim($path, '/') ?: '/';
        $method = strtoupper($method);
        $allowedMethods = [];

        foreach ($this->routes as $route) {
            $matches = [];

            if (preg_match($route['pattern'], $path, $matches) !== 1) {
                continue;
            }

            $allowedMethods[$route['method']] = true;
            $parameters = [];

            foreach ($route['parameters'] as $parameter) {
                $parameters[$parameter] = (string) $matches[$parameter];
            }

            if ($route['method'] === $method) {
                ($route['handler'])($parameters);
                return;
            }
        }

        if ($allowedMethods !== []) {
            $methods = array_keys($allowedMethods);
            sort($methods, SORT_STRING);
            header('Allow: ' . implode(', ', $methods));
            JsonResponse::error('Method not allowed', 405);
            return;
        }

        JsonResponse::error('Route not found', 404);
    }

    /**
     * @param callable(array<string, string>): void $handler
     */
    private function add(string $method, string $path, callable $handler): void
    {
        $parts = preg_split('/(\{[A-Za-z][A-Za-z0-9_]*\})/', $path, -1, PREG_SPLIT_DELIM_CAPTURE);
        $pattern = '~^';
        $parameters = [];

        foreach ($parts as $part) {
            if (preg_match('/^\{([A-Za-z][A-Za-z0-9_]*)\}$/', $part, $match) === 1) {
                if (in_array($match[1], $parameters, true)) {
                    throw new \LogicException('A route parameter name cannot be repeated.');
                }

                $parameters[] = $match[1];
                $pattern .= '(?P<' . $match[1] . '>[^/]+)';
                continue;
            }

            $pattern .= preg_quote($part, '~');
        }

        $pattern .= '$~D';

        foreach ($this->routes as $route) {
            if ($route['method'] === $method && $route['path'] === $path) {
                throw new \LogicException('A route with the same method and path is already registered.');
            }
        }

        $this->routes[] = [
            'method' => $method,
            'path' => $path,
            'pattern' => $pattern,
            'parameters' => $parameters,
            'handler' => $handler,
        ];
    }
}
