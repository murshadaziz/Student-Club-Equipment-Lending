<?php
declare(strict_types=1);
require __DIR__ . '/../../src/bootstrap.php';

// Manager only: check an approved booking back in and update the item's condition.
$user = api_init(['POST'], requireRole: 'manager');
$pdo  = db();
$in   = read_json();

$id        = parse_id($in['id'] ?? null);
$condition = $in['condition'] ?? null;
$checklist = $in['checklist'] ?? null;

$errors = [];
if ($id === null)                                         { $errors['id'] = 'Choose an approved booking.'; }
if (!is_string($condition) || !in_array($condition, CONDITIONS, true)) {
    $errors['condition'] = 'Choose the condition after return.';
}
if (!is_array($checklist) || count($checklist) !== 4 || array_filter($checklist, 'is_bool') !== $checklist) {
    $errors['checklist'] = 'The checklist must have four yes/no answers.';
} elseif ($condition === 'Good' && in_array(false, $checklist, true)) {
    $errors['condition'] = "Checklist is incomplete, so the condition can't be 'Good'.";
}
if ($errors) {
    throw new ApiException(422, reset($errors), 'validation', $errors);
}

in_transaction($pdo, static function () use ($pdo, $id, $condition): void {
    $r = find_reservation($pdo, $id);
    if ($r === null) {
        throw new ApiException(404, 'Reservation not found.', 'not_found');
    }
    if ($r['status'] !== 'approved') {
        throw new ApiException(409, 'Only approved bookings can be returned.', 'not_approved');
    }
    $pdo->prepare("UPDATE reservations SET status = 'returned', returned_at = datetime('now'), updated_at = datetime('now') WHERE id = :id")
        ->execute([':id' => $id]);
    $pdo->prepare('UPDATE items SET item_condition = :c WHERE id = :item')
        ->execute([':c' => $condition, ':item' => (int) $r['item_id']]);
});

json_out(200, ['reservation' => reservation_view($pdo, $id, (int) $user['id'])]);
