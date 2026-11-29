<?php
declare(strict_types=1);

/**
 * Self-contained API tests.
 *   php tests/run_tests.php
 *
 * It builds a temporary database, starts PHP's built-in server on a spare port,
 * runs the checks over real HTTP (cookies + CSRF header, like the browser), then cleans up.
 * Needs the curl extension. Your real database is never touched.
 */

if (PHP_SAPI !== 'cli') {
    exit('Run from the command line.');
}
if (!extension_loaded('curl')) {
    fwrite(STDERR, "The curl PHP extension is required to run these tests.\n");
    exit(2);
}

date_default_timezone_set('Asia/Karachi');

$root = dirname(__DIR__);
$port = (int) (getenv('TEST_PORT') ?: 8765);
$base = "http://127.0.0.1:$port";
$dbFile = sys_get_temp_dir() . '/clubgear_test_' . getmypid() . '.sqlite';

// "NUL" on Windows, "/dev/null" everywhere else (used to silence the server's output).
$nullDevice = PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null';
$env = array_merge(getenv(), ['CLUBGEAR_DB' => $dbFile]);

// Array-form commands avoid the shell, so paths with spaces ("D:\Web Engineering\...") are fine.
$seed = proc_open(
    [PHP_BINARY, $root . '/db/seed.php'],
    [0 => ['file', $nullDevice, 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
    $seedPipes,
    null,
    $env
);
if (!is_resource($seed)) {
    fwrite(STDERR, "Could not run db/seed.php.\n");
    exit(2);
}
$seedOut = stream_get_contents($seedPipes[1]) . stream_get_contents($seedPipes[2]);
if (proc_close($seed) !== 0) {
    fwrite(STDERR, "Seeding failed:\n$seedOut\n");
    exit(2);
}

$server = proc_open(
    [PHP_BINARY, '-S', "127.0.0.1:$port", '-t', $root . '/public'],
    [0 => ['file', $nullDevice, 'r'], 1 => ['file', $nullDevice, 'w'], 2 => ['file', $nullDevice, 'w']],
    $pipes,
    null,
    $env
);
if (!is_resource($server)) {
    fwrite(STDERR, "Could not start the PHP server process.\n");
    exit(2);
}
register_shutdown_function(static function () use ($server, $dbFile): void {
    if (is_resource($server)) {
        proc_terminate($server);
    }
    @unlink($dbFile);
});

$up = false;
for ($i = 0; $i < 50 && !$up; $i++) {
    $sock = @fsockopen('127.0.0.1', $port, $errno, $errstr, 0.2);
    if ($sock) {
        fclose($sock);
        $up = true;
    } else {
        usleep(100000);
    }
}
if (!$up) {
    fwrite(STDERR, "Could not start the test server on port $port (set TEST_PORT to use another).\n");
    exit(2);
}

/* ---------- tiny HTTP client with a cookie jar ---------- */

final class Client
{
    private string $jar;
    public string $csrf = '';

    public function __construct(private string $base)
    {
        $this->jar = (string) tempnam(sys_get_temp_dir(), 'cj');
        [, $d] = $this->request('GET', '/api/session.php');
        $this->csrf = (string) ($d['csrf'] ?? '');
    }

    /** @return array{0:int,1:array,2:string} status, decoded JSON, raw body */
    public function request(string $method, string $path, ?array $body = null, bool $withCsrf = true, ?string $csrfOverride = null): array
    {
        $ch = curl_init($this->base . $path);
        $headers = ['Accept: application/json'];
        if ($method !== 'GET' && $withCsrf) {
            $headers[] = 'X-CSRF-Token: ' . ($csrfOverride ?? $this->csrf);
        }
        if ($body !== null) {
            $headers[] = 'Content-Type: application/json';
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
        }
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST  => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => $headers,
            CURLOPT_COOKIEJAR      => $this->jar,
            CURLOPT_COOKIEFILE     => $this->jar,
            CURLOPT_TIMEOUT        => 10,
        ]);
        $raw = (string) curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        return [$status, json_decode($raw, true) ?? [], $raw];
    }

    public function login(string $email, string $password = 'Gear#2026'): array
    {
        $res = $this->request('POST', '/api/login.php', ['email' => $email, 'password' => $password]);
        if ($res[0] === 200) {
            $this->csrf = (string) $res[1]['csrf'];
        }
        return $res;
    }
}

/* ---------- assertions ---------- */

$passed = 0;
$failed = 0;
function check(string $name, bool $ok, string $detail = ''): void
{
    global $passed, $failed;
    if ($ok) {
        $passed++;
        echo "  PASS  $name\n";
    } else {
        $failed++;
        echo "  FAIL  $name" . ($detail !== '' ? "  ($detail)" : '') . "\n";
    }
}
function section(string $title): void
{
    echo "\n$title\n";
}
$day = static fn (int $n): string => date('Y-m-d', strtotime("+$n days"));

/* ---------- tests ---------- */

$ayesha  = new Client($base);
$bilal   = new Client($base);
$manager = new Client($base);
$guest   = new Client($base);
$ayesha->login('ayesha@club.test');
$bilal->login('bilal@club.test');
$manager->login('manager@club.test');

section('TC1  Invalid and missing input is rejected by the server');
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', []);
check('empty body -> 422', $s === 422, "got $s");
check('every field reported', isset($d['fields']['item_id'], $d['fields']['start_date'], $d['fields']['end_date'], $d['fields']['purpose']));
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 8, 'start_date' => $day(5), 'end_date' => $day(3), 'purpose' => 'Banner for recruitment',
]);
check('end before start -> 422', $s === 422 && isset($d['fields']['end_date']), "got $s");
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 8, 'start_date' => '2020-01-01', 'end_date' => '2020-01-02', 'purpose' => 'Banner for recruitment',
]);
check('start date in the past -> 422', $s === 422 && isset($d['fields']['start_date']), "got $s");
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 8, 'start_date' => '2026-02-31', 'end_date' => '2026-03-01', 'purpose' => 'Banner for recruitment',
]);
check('impossible date 2026-02-31 -> 422', $s === 422 && isset($d['fields']['start_date']), "got $s");
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 6, 'start_date' => $day(20), 'end_date' => $day(21), 'purpose' => 'Power for the event',
]);
check('item that needs repair -> 422', $s === 422 && isset($d['fields']['item_id']), "got $s");
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 999, 'start_date' => $day(20), 'end_date' => $day(21), 'purpose' => 'Does not exist',
]);
check('unknown item -> 422', $s === 422 && isset($d['fields']['item_id']), "got $s");
[$s] = $guest->login('ayesha@club.test', 'wrong-password');
check('wrong password -> 401', $s === 401, "got $s");
[$s, $d] = $guest->login('not-an-email', '');
check('malformed login -> 422', $s === 422 && isset($d['fields']['email'], $d['fields']['password']), "got $s");

section('TC2  Create then update a reservation (successful workflow)');
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 8, 'start_date' => $day(20), 'end_date' => $day(21), 'purpose' => 'Banner for open day',
]);
check('create -> 201 and pending', $s === 201 && ($d['reservation']['status'] ?? '') === 'pending', "got $s");
$newId = (int) ($d['reservation']['id'] ?? 0);
[$s, $d] = $ayesha->request('PUT', "/api/reservations.php?id=$newId", [
    'item_id' => 8, 'start_date' => $day(22), 'end_date' => $day(23), 'purpose' => 'Banner for the open day',
]);
check('update -> 200', $s === 200, "got $s");
check('update changed purpose and dates',
    ($d['reservation']['purpose'] ?? '') === 'Banner for the open day' && ($d['reservation']['start_date'] ?? '') === $day(22));
[$s, $d] = $ayesha->request('GET', '/api/reservations.php');
$found = array_values(array_filter($d['reservations'] ?? [], static fn ($r) => $r['id'] === $newId));
check('read: change is persisted', $s === 200 && count($found) === 1 && $found[0]['start_date'] === $day(22));

section('TC3  Not logged in -> 401');
[$s] = $guest->request('GET', '/api/reservations.php');
check('GET reservations without login -> 401', $s === 401, "got $s");
[$s] = $guest->request('POST', '/api/reservations.php', [
    'item_id' => 8, 'start_date' => $day(30), 'end_date' => $day(31), 'purpose' => 'Sneaky booking',
]);
check('POST reservation without login -> 401', $s === 401, "got $s");

section('TC4  Ownership: you cannot change someone else\'s reservation');
[$s, $d] = $bilal->request('PUT', "/api/reservations.php?id=$newId", [
    'item_id' => 8, 'start_date' => $day(40), 'end_date' => $day(41), 'purpose' => 'Taking over this booking',
]);
check('other member PUT -> 403', $s === 403 && ($d['code'] ?? '') === 'forbidden', "got $s");
[$s] = $bilal->request('DELETE', "/api/reservations.php?id=$newId");
check('other member DELETE -> 403', $s === 403, "got $s");
[$s, $d] = $bilal->request('GET', '/api/reservations.php');
$leak = array_filter($d['reservations'] ?? [], static fn ($r) => $r['id'] === $newId);
check('other member cannot even see it in the list', $s === 200 && count($leak) === 0);

section('TC5  Roles: only managers decide and return');
[$s, $d] = $ayesha->request('POST', '/api/decide.php', ['id' => $newId, 'decision' => 'approved']);
check('member tries to approve -> 403', $s === 403, "got $s");
[$s] = $ayesha->request('POST', '/api/return.php', ['id' => 1, 'condition' => 'Good', 'checklist' => [true, true, true, true]]);
check('member tries to return -> 403', $s === 403, "got $s");
[$s, $d] = $manager->request('POST', '/api/decide.php', ['id' => $newId, 'decision' => 'approved']);
check('manager approves -> 200 approved', $s === 200 && ($d['reservation']['status'] ?? '') === 'approved', "got $s");
[$s, $d] = $ayesha->request('PUT', "/api/reservations.php?id=$newId", [
    'item_id' => 8, 'start_date' => $day(24), 'end_date' => $day(25), 'purpose' => 'Edit after approval',
]);
check('editing an approved booking -> 409', $s === 409 && ($d['code'] ?? '') === 'not_editable', "got $s");

section('TC6  CSRF protection');
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 2, 'start_date' => $day(30), 'end_date' => $day(31), 'purpose' => 'No token sent',
], withCsrf: false);
check('missing CSRF token -> 403', $s === 403 && ($d['code'] ?? '') === 'csrf', "got $s");
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 2, 'start_date' => $day(30), 'end_date' => $day(31), 'purpose' => 'Wrong token sent',
], csrfOverride: 'not-the-real-token');
check('wrong CSRF token -> 403', $s === 403 && ($d['code'] ?? '') === 'csrf', "got $s");
[$s] = $ayesha->request('POST', '/api/logout.php', null, withCsrf: false);
check('logout without token -> 403', $s === 403, "got $s");

section('TC7  Booking conflicts');
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 8, 'start_date' => $day(7), 'end_date' => $day(8), 'purpose' => 'Overlaps the seeded booking',
]);
check('overlapping dates -> 409 conflict', $s === 409 && ($d['code'] ?? '') === 'conflict', "got $s");

section('TC8  Return checklist and condition update');
[$s, $d] = $manager->request('POST', '/api/return.php', ['id' => 2, 'condition' => 'Good', 'checklist' => [true, true, false, true]]);
check('incomplete checklist cannot be "Good" -> 422', $s === 422, "got $s");
[$s] = $manager->request('POST', '/api/return.php', ['id' => 2, 'condition' => 'Good', 'checklist' => 'yes']);
check('malformed checklist -> 422', $s === 422, "got $s");
[$s, $d] = $manager->request('POST', '/api/return.php', ['id' => 2, 'condition' => 'Needs repair', 'checklist' => [true, true, false, true]]);
check('valid return -> 200 returned', $s === 200 && ($d['reservation']['status'] ?? '') === 'returned', "got $s");
[$s, $d] = $guest->request('GET', '/api/items.php?q=projector');
check('item condition updated -> Under repair', $s === 200 && ($d['items'][0]['status'] ?? '') === 'Under repair', json_encode($d['items'][0] ?? []));
[$s] = $manager->request('POST', '/api/return.php', ['id' => 2, 'condition' => 'Fair', 'checklist' => [true, true, true, true]]);
check('returning twice -> 409', $s === 409, "got $s");

section('TC9  Cancel (delete) your own pending reservation');
[$s, $d] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 2, 'start_date' => $day(50), 'end_date' => $day(51), 'purpose' => 'Booking to cancel',
]);
$cancelId = (int) ($d['reservation']['id'] ?? 0);
[$s, $d] = $ayesha->request('DELETE', "/api/reservations.php?id=$cancelId");
check('delete own pending -> 200', $s === 200 && ($d['deleted'] ?? false) === true, "got $s");
[$s] = $ayesha->request('DELETE', "/api/reservations.php?id=$cancelId");
check('delete again -> 404', $s === 404, "got $s");
[$s] = $ayesha->request('DELETE', '/api/reservations.php?id=abc');
check('bad id -> 400', $s === 400, "got $s");

section('TC10  Injection and output safety');
[$s, $d] = $guest->request('GET', '/api/items.php?q=' . rawurlencode("' OR 1=1 --"));
check('SQL injection text is treated as plain text', $s === 200 && ($d['shown'] ?? -1) === 0, "got $s shown=" . ($d['shown'] ?? '?'));
[$s, $d] = $guest->request('GET', '/api/items.php?q=' . rawurlencode('%'));
check('LIKE wildcard % is matched literally', $s === 200 && ($d['shown'] ?? -1) === 0);
[$s] = $guest->request('GET', '/api/items.php?condition=Broken');
check('unknown filter value -> 422', $s === 422, "got $s");
[$s, $d, $raw] = $ayesha->request('POST', '/api/reservations.php', [
    'item_id' => 2, 'start_date' => $day(60), 'end_date' => $day(61), 'purpose' => '<script>alert(1)</script>',
]);
check('script text is stored as plain text', $s === 201 && ($d['reservation']['purpose'] ?? '') === '<script>alert(1)</script>');
check('JSON response never contains a raw "<script>" tag', !str_contains($raw, '<script>'));
[$s] = $ayesha->request('PATCH', '/api/reservations.php?id=1', []);
check('unsupported method -> 405', $s === 405, "got $s");

section('TC11  Sessions');
[$s, $d] = $ayesha->request('GET', '/api/session.php');
check('session reports the logged-in member', ($d['user']['role'] ?? '') === 'member' && !isset($d['user']['password_hash']));
$ayesha->request('POST', '/api/logout.php', []);
[$s] = $ayesha->request('GET', '/api/reservations.php');
check('after logout -> 401', $s === 401, "got $s");

echo "\n----------------------------------------\n";
echo "Passed: $passed   Failed: $failed\n";
exit($failed === 0 ? 0 : 1);