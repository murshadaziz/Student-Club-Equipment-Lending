<?php
declare(strict_types=1);

/**
 * Creates the schema and loads sample data.
 *   php db/seed.php
 * WARNING: drops and recreates all tables.
 * Set CLUBGEAR_DB=/path/to/file.sqlite to use a different database file.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Run this script from the command line.');
}

date_default_timezone_set('Asia/Karachi');

$path = getenv('CLUBGEAR_DB') ?: __DIR__ . '/club_gear.sqlite';

$pdo = new PDO('sqlite:' . $path, null, null, [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);
$pdo->exec('PRAGMA foreign_keys = ON');
$pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));

// Demo accounts (fictional people). Same password for all of them, see README.
const DEMO_PASSWORD = 'clubgear';

$users = [
    // name,             email,               student_id, role
    ['Murshad Aziz',  'manager@club.test', '100001', 'manager'],
    ['Armaghan Mehmood',    'armaghan@club.test',  '200101', 'member'],
    ['Rida Shah',    'rida@club.test',   '200102', 'member'],
    ['Manahil Faran',     'manahil@club.test',    '200103', 'member'],
    ['Ali Abdullah Abbasi',    'ali@club.test',    '200104', 'member'],
];
$insUser = $pdo->prepare(
    'INSERT INTO users (name, email, student_id, password_hash, role)
     VALUES (:name, :email, :sid, :hash, :role)'
);
foreach ($users as [$name, $email, $sid, $role]) {
    $insUser->execute([
        ':name' => $name, ':email' => $email, ':sid' => $sid,
        ':hash' => password_hash(DEMO_PASSWORD, PASSWORD_DEFAULT), ':role' => $role,
    ]);
}

$items = [
    ['Canon DSLR camera',   'Media',     'Good'],
    ['Tripod',              'Media',     'Good'],
    ['Epson projector',     'Display',   'Fair'],
    ['Wireless mic set',    'Audio',     'Good'],
    ['Portable speaker',    'Audio',     'Fair'],
    ['20m extension cable', 'Power',     'Needs repair'],
    ['Laptop',              'Computing', 'Good'],
    ['Banner stand',        'Display',   'Good'],
];
$insItem = $pdo->prepare('INSERT INTO items (name, category, item_condition) VALUES (:n, :c, :cond)');
foreach ($items as [$n, $c, $cond]) {
    $insItem->execute([':n' => $n, ':c' => $c, ':cond' => $cond]);
}

// Dates are relative to today so the Reserved / In use statuses always show up.
$d = static fn (int $offset): string => date('Y-m-d', strtotime(($offset >= 0 ? '+' : '') . $offset . ' days'));

$reservations = [
    // item, user, from, to, purpose, status
    [1, 2,  2,  4, 'Society photoshoot',   'approved'],
    [3, 3, -1,  1, 'Orientation session',  'approved'],
    [4, 4,  5,  6, 'Debate night',         'pending'],
    [5, 5,  9, 10, 'Club social',          'pending'],
    [7, 2, -10, -8, 'Workshop slides',     'returned'],
    [2, 3,  3,  4, 'Personal project',     'rejected'],
    [8, 4,  7,  8, 'Recruitment drive',    'approved'],
];
$insRes = $pdo->prepare(
    'INSERT INTO reservations (item_id, user_id, start_date, end_date, purpose, status)
     VALUES (:item, :user, :s, :e, :p, :st)'
);
foreach ($reservations as [$item, $user, $from, $to, $purpose, $status]) {
    $insRes->execute([
        ':item' => $item, ':user' => $user, ':s' => $d($from), ':e' => $d($to),
        ':p' => $purpose, ':st' => $status,
    ]);
}

echo "Database ready: $path\n";
echo count($users) . ' users, ' . count($items) . ' items, ' . count($reservations) . " reservations.\n";
echo 'Demo password for every account: ' . DEMO_PASSWORD . "\n";
