<?php
declare(strict_types=1);
require __DIR__ . '/../../src/bootstrap.php';

// Manager only: approve or reject a pending reservation.
$user = api_init(['POST'], requireRole: 'manager');
$pdo  = db();
$in   = read_json();

$id       = parse_id($in['id'] ?? null);
$decision = $in['decision'] ?? null;
$errors   = [];
if ($id === null)                                             { $errors['id'] = 'A reservation id is required.'; }
if (!in_array($decision, ['approved', 'rejected'], true))     { $errors['decision'] = 'Decision must be approved or rejected.'; }
if ($errors) {
    throw new ApiException(422, 'Invalid request.', 'validation', $errors);
}

in_transaction($pdo, static function () use ($pdo, $id, $decision): void {
    $r = find_reservation($pdo, $id);
    if ($r === null) {
        throw new ApiException(404, 'Reservation not found.', 'not_found');
    }
    if ($r['status'] !== 'pending') {
        throw new ApiException(409, 'Only pending reservations can be decided.', 'not_pending');
    }
    if ($decision === 'approved') {
        $item = find_item($pdo, (int) $r['item_id']);
        if ($item === null || $item['item_condition'] === 'Needs repair') {
            throw new ApiException(409, "Can't approve: this item needs repair.", 'conflict');
        }
        if (find_approved_overlap($pdo, (int) $r['item_id'], $r['start_date'], $r['end_date'], $id) !== null) {
            throw new ApiException(409, "Can't approve: another approved booking overlaps these dates.", 'conflict');
        }
    }
    $st = $pdo->prepare("UPDATE reservations SET status = :st, updated_at = datetime('now') WHERE id = :id");
    $st->execute([':st' => $decision, ':id' => $id]);
});

json_out(200, ['reservation' => reservation_view($pdo, $id, (int) $user['id'])]);
