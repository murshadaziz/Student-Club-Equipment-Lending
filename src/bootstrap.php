<?php
declare(strict_types=1);

/**
 * Shared bootstrap: configuration, PDO connection, sessions, CSRF, JSON helpers.
 * Every endpoint requires this file first.
 */

date_default_timezone_set('Asia/Karachi');
ini_set('display_errors', '0');   // never leak stack traces to the browser
ini_set('log_errors', '1');
error_reporting(E_ALL);

const CONDITIONS    = ['Good', 'Fair', 'Needs repair'];
const RES_STATUSES  = ['pending', 'approved', 'rejected', 'returned'];
const ITEM_STATUSES = ['Available', 'Reserved', 'In use', 'Under repair'];

require_once __DIR__ . '/validation.php';
require_once __DIR__ . '/reservations.php';

/* ---------- Errors ---------- */

/** Throw this anywhere to stop with a JSON error (and roll back an open transaction). */
final class ApiException extends RuntimeException
{
    public function __construct(
        public int $status,
        string $message,
        public string $errorCode = 'error',
        public array $fields = []
    ) {
        parent::__construct($message);
    }
}

set_exception_handler(static function (Throwable $t): void {
    if ($t instanceof ApiException) {
        json_error($t->status, $t->getMessage(), $t->errorCode, $t->fields);
    }
    // Unexpected error: log the details, show the user nothing sensitive.
    error_log('[clubgear] ' . get_class($t) . ': ' . $t->getMessage() . ' @ ' . $t->getFile() . ':' . $t->getLine());
    if (!headers_sent()) {
        json_error(500, 'Something went wrong on the server. Please try again.', 'server');
    }
});

/* ---------- Output ---------- */

/** HTML-encode text for use in HTML pages. */
function e(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function json_out(int $status, array $payload): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    // HEX flags turn < > & ' " into \uXXXX, so JSON can never be read as HTML.
    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP
        | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR
    );
    exit;
}

function json_error(int $status, string $message, string $code = 'error', array $fields = []): never
{
    $body = ['error' => $message, 'code' => $code];
    if ($fields) {
        $body['fields'] = $fields;
    }
    json_out($status, $body);
}

/* ---------- Database ---------- */

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $path = getenv('CLUBGEAR_DB') ?: dirname(__DIR__) . '/db/club_gear.sqlite';
    if (!is_file($path)) {
        throw new RuntimeException("Database file not found at $path. Run: php db/seed.php");
    }
    $pdo = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec('PRAGMA busy_timeout = 3000');
    return $pdo;
}

/** Run $fn inside a write transaction (BEGIN IMMEDIATE stops two requests booking the same item). */
function in_transaction(PDO $pdo, callable $fn): mixed
{
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $result = $fn();
        $pdo->exec('COMMIT');
        return $result;
    } catch (Throwable $t) {
        $pdo->exec('ROLLBACK');
        throw $t;
    }
}

/* ---------- Sessions, auth, CSRF ---------- */

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('clubgear');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'httponly' => true,      // JavaScript cannot read the session cookie
        'samesite' => 'Lax',     // not sent on cross-site POSTs
        'secure'   => !empty($_SERVER['HTTPS']) || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https',
    ]);
    session_start();
}

function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_check(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sent) || $sent === '' || !hash_equals(csrf_token(), $sent)) {
        throw new ApiException(403, 'Your session token is missing or out of date. Please try again.', 'csrf');
    }
}

/** The logged-in user row, or null. Always read from the database, never trusted from the browser. */
function current_user(): ?array
{
    start_session();
    $id = $_SESSION['uid'] ?? null;
    if (!is_int($id)) {
        return null;
    }
    $st = db()->prepare('SELECT id, name, email, student_id, role FROM users WHERE id = :id');
    $st->execute([':id' => $id]);
    return $st->fetch() ?: null;
}

/** Shape of a user sent to the browser (no password hash, no email needed). */
function public_user(array $u): array
{
    return ['id' => (int) $u['id'], 'name' => $u['name'], 'student_id' => $u['student_id'], 'role' => $u['role']];
}

/**
 * Standard start of every endpoint: method check, session, CSRF (for non-GET), login and role checks.
 */
function api_init(array $allowedMethods, bool $requireLogin = true, ?string $requireRole = null): ?array
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($method, $allowedMethods, true)) {
        header('Allow: ' . implode(', ', $allowedMethods));
        throw new ApiException(405, 'Method not allowed.', 'method');
    }
    start_session();
    if ($method !== 'GET' && $method !== 'HEAD') {
        csrf_check();
    }
    $user = current_user();
    if ($requireLogin && $user === null) {
        throw new ApiException(401, 'Please log in first.', 'unauthenticated');
    }
    if ($requireRole !== null && $user !== null && $user['role'] !== $requireRole) {
        throw new ApiException(403, 'You do not have permission to do that.', 'forbidden');
    }
    return $user;
}

/** Decode the JSON request body into an array. */
function read_json(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $type = $_SERVER['CONTENT_TYPE'] ?? $_SERVER['HTTP_CONTENT_TYPE'] ?? '';
    if (stripos((string) $type, 'application/json') !== 0) {
        throw new ApiException(415, 'Send the request body as application/json.', 'bad_type');
    }
    try {
        $data = json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new ApiException(400, 'Request body is not valid JSON.', 'bad_json');
    }
    if (!is_array($data)) {
        throw new ApiException(400, 'Request body must be a JSON object.', 'bad_json');
    }
    return $data;
}

/** Read a positive integer id from the query string (?id=5). */
function query_id(): int
{
    $raw = $_GET['id'] ?? '';
    if (!is_string($raw) || !ctype_digit($raw) || (int) $raw < 1) {
        throw new ApiException(400, 'A valid ?id= is required.', 'bad_id');
    }
    return (int) $raw;
}
