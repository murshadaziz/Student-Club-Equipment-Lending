<?php
declare(strict_types=1);
require __DIR__ . '/../../src/bootstrap.php';

/**
 * Reservations: full CRUD.
 *   GET    /api/reservations.php            list (members: their own; managers: all)
 *   POST   /api/reservations.php            create (status starts as pending)
 *   PUT    /api/reservations.php?id=N       update your own pending reservation
 *   DELETE /api/reservations.php?id=N       cancel your own pending reservation
 */
$user   = api_init(['GET', 'POST', 'PUT', 'DELETE']);
$pdo    = db();
$method = $_SERVER['REQUEST_METHOD'];
$uid    = (int) $user['id'];

/** Checks shared by create and update: item exists, is usable, and dates are free. */
function check_item_and_dates(PDO $pdo, array $clean, ?int $excludeId): void
{
    $item = find_item($pdo, $clean['item_id']);
    if ($item === null) {
        throw new ApiException(422, 'That item does not exist.', 'validation', ['item_id' => 'Choose an item from the list.']);
    }
    if ($item['item_condition'] === 'Needs repair') {
        throw new ApiException(422, 'That item needs repair and cannot be reserved.', 'validation', ['item_id' => 'This item needs repair.']);
    }
    $clash = find_conflict($pdo, $clean['item_id'], $clean['start_date'], $clean['end_date'], $excludeId);
    if ($clash !== null) {
        throw new ApiException(
            409,
            "Not available: {$item['name']} is already booked {$clash['start_date']} to {$clash['end_date']}. Pick other dates.",
            'conflict'
        );
    }
}

if ($method === 'GET') {
    $filter = (string) ($_GET['status'] ?? '');
    if ($filter !== '' && !in_array($filter, RES_STATUSES, true)) {
        throw new ApiException(422, 'Unknown status filter.', 'validation', ['status' => 'Unknown status.']);
    }
    $sql = 'SELECT r.id, r.item_id, i.name AS item_name, r.user_id, u.name AS borrower_name,
                   u.student_id, r.start_date, r.end_date, r.purpose, r.status
            FROM reservations r
            JOIN items i ON i.id = r.item_id
            JOIN users u ON u.id = r.user_id
            WHERE 1 = 1';
    $params = [];
    if ($user['role'] !== 'manager') {                 // ownership: members only see their own
        $sql .= ' AND r.user_id = :uid';
        $params[':uid'] = $uid;
    }
    if ($filter !== '') {
        $sql .= ' AND r.status = :st';
        $params[':st'] = $filter;
    }
    $sql .= " ORDER BY CASE r.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'returned' THEN 2 ELSE 3 END,
                       r.start_date, r.id";
    $st = $pdo->prepare($sql);
    $st->execute($params);
    $out = array_map(static fn (array $row): array => shape_reservation($row, $uid), $st->fetchAll());
    json_out(200, ['reservations' => $out, 'count' => count($out)]);
}

if ($method === 'POST') {
    $input = read_json();
    [$clean, $errors] = validate_reservation_input($input);
    if ($errors) {
        throw new ApiException(422, 'Please fix the highlighted fields.', 'validation', $errors);
    }
    $id = in_transaction($pdo, static function () use ($pdo, $clean, $uid): int {
        check_item_and_dates($pdo, $clean, null);
        $st = $pdo->prepare(
            "INSERT INTO reservations (item_id, user_id, start_date, end_date, purpose, status)
             VALUES (:item, :user, :s, :e, :p, 'pending')"
        );
        $st->execute([
            ':item' => $clean['item_id'], ':user' => $uid,
            ':s' => $clean['start_date'], ':e' => $clean['end_date'], ':p' => $clean['purpose'],
        ]);
        return (int) $pdo->lastInsertId();
    });
    json_out(201, ['reservation' => reservation_view($pdo, $id, $uid)]);
}

// PUT and DELETE both need an existing reservation that the caller owns.
$id  = query_id();
$row = find_reservation($pdo, $id);
if ($row === null) {
    throw new ApiException(404, 'Reservation not found.', 'not_found');
}
if ((int) $row['user_id'] !== $uid) {                  // ownership check
    throw new ApiException(403, 'You can only change your own reservations.', 'forbidden');
}

if ($method === 'PUT') {
    $input = read_json();
    in_transaction($pdo, static function () use ($pdo, $id, $input): void {
        $current = find_reservation($pdo, $id);        // re-read inside the lock
        if ($current === null || $current['status'] !== 'pending') {
            throw new ApiException(409, 'Only pending reservations can be edited.', 'not_editable');
        }
        [$clean, $errors] = validate_reservation_input($input);
        if ($errors) {
            throw new ApiException(422, 'Please fix the highlighted fields.', 'validation', $errors);
        }
        check_item_and_dates($pdo, $clean, $id);
        $st = $pdo->prepare(
            "UPDATE reservations
             SET item_id = :item, start_date = :s, end_date = :e, purpose = :p, updated_at = datetime('now')
             WHERE id = :id"
        );
        $st->execute([
            ':item' => $clean['item_id'], ':s' => $clean['start_date'],
            ':e' => $clean['end_date'], ':p' => $clean['purpose'], ':id' => $id,
        ]);
    });
    json_out(200, ['reservation' => reservation_view($pdo, $id, $uid)]);
}

// DELETE
in_transaction($pdo, static function () use ($pdo, $id): void {
    $current = find_reservation($pdo, $id);
    if ($current === null || $current['status'] !== 'pending') {
        throw new ApiException(409, 'Only pending reservations can be cancelled.', 'not_cancellable');
    }
    $st = $pdo->prepare('DELETE FROM reservations WHERE id = :id');
    $st->execute([':id' => $id]);
});
json_out(200, ['deleted' => true, 'id' => $id]);
