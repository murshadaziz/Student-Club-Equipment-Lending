<?php
declare(strict_types=1);
require __DIR__ . '/../../src/bootstrap.php';

// Public read: anyone can browse the inventory.
api_init(['GET'], requireLogin: false);
$pdo = db();

$q         = trim((string) ($_GET['q'] ?? ''));
$condition = (string) ($_GET['condition'] ?? '');
$status    = (string) ($_GET['status'] ?? '');

$errors = [];
if (text_length($q) > 60)                                   { $errors['q'] = 'Search text is too long.'; }
if ($condition !== '' && !in_array($condition, CONDITIONS, true))    { $errors['condition'] = 'Unknown condition.'; }
if ($status !== '' && !in_array($status, ITEM_STATUSES, true))       { $errors['status'] = 'Unknown status.'; }
if ($errors) {
    throw new ApiException(422, 'Invalid filter.', 'validation', $errors);
}

$total = (int) $pdo->query('SELECT COUNT(*) FROM items')->fetchColumn();

$sql = 'SELECT id, name, category, item_condition FROM items WHERE 1 = 1';
$params = [];
if ($q !== '') {
    // Escape LIKE wildcards so the search text is matched literally.
    $like = '%' . addcslashes($q, '%_\\') . '%';
    $sql .= " AND (name LIKE :q ESCAPE '\\' OR category LIKE :q ESCAPE '\\')";
    $params[':q'] = $like;
}
if ($condition !== '') {
    $sql .= ' AND item_condition = :cond';
    $params[':cond'] = $condition;
}
$st = $pdo->prepare($sql . ' ORDER BY name');
$st->execute($params);
$rows = $st->fetchAll();

// Approved bookings per item, to calculate the status.
$ranges = [];
foreach ($pdo->query("SELECT item_id, start_date, end_date FROM reservations WHERE status = 'approved'") as $r) {
    $ranges[(int) $r['item_id']][] = $r;
}

$today = today_str();
$items = [];
foreach ($rows as $row) {
    $s = item_status($row['item_condition'], $ranges[(int) $row['id']] ?? [], $today);
    if ($status !== '' && $s !== $status) {
        continue;
    }
    $items[] = [
        'id'        => (int) $row['id'],
        'name'      => $row['name'],
        'category'  => $row['category'],
        'condition' => $row['item_condition'],
        'status'    => $s,
    ];
}

json_out(200, ['items' => $items, 'shown' => count($items), 'total' => $total]);