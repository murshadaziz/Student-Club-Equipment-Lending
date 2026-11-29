<?php
declare(strict_types=1);

/**
 * Reservation and item logic shared by several endpoints.
 * Every query that touches user input uses a prepared statement.
 */

/** Calculated item status (same rules as Assignment 1). */
function item_status(string $condition, array $approvedRanges, string $today): string
{
    if ($condition === 'Needs repair') {
        return 'Under repair';
    }
    foreach ($approvedRanges as $r) {
        if ($r['start_date'] <= $today && $today <= $r['end_date']) {
            return 'In use';
        }
    }
    foreach ($approvedRanges as $r) {
        if ($r['start_date'] > $today) {
            return 'Reserved';
        }
    }
    return 'Available';
}

/** First pending/approved booking for the item that overlaps start..end, or null. */
function find_conflict(PDO $pdo, int $itemId, string $start, string $end, ?int $excludeId = null): ?array
{
    $sql = "SELECT id, start_date, end_date, status FROM reservations
            WHERE item_id = :item
              AND status IN ('pending', 'approved')
              AND start_date <= :end AND :start <= end_date";
    $params = [':item' => $itemId, ':start' => $start, ':end' => $end];
    if ($excludeId !== null) {
        $sql .= ' AND id <> :ex';
        $params[':ex'] = $excludeId;
    }
    $st = $pdo->prepare($sql . ' LIMIT 1');
    $st->execute($params);
    return $st->fetch() ?: null;
}

/** Same check, but only against approved bookings (used when a manager approves). */
function find_approved_overlap(PDO $pdo, int $itemId, string $start, string $end, int $excludeId): ?array
{
    $st = $pdo->prepare(
        "SELECT id, start_date, end_date FROM reservations
         WHERE item_id = :item AND status = 'approved' AND id <> :ex
           AND start_date <= :end AND :start <= end_date
         LIMIT 1"
    );
    $st->execute([':item' => $itemId, ':start' => $start, ':end' => $end, ':ex' => $excludeId]);
    return $st->fetch() ?: null;
}

function find_item(PDO $pdo, int $itemId): ?array
{
    $st = $pdo->prepare('SELECT id, name, category, item_condition FROM items WHERE id = :id');
    $st->execute([':id' => $itemId]);
    return $st->fetch() ?: null;
}

function find_reservation(PDO $pdo, int $id): ?array
{
    $st = $pdo->prepare('SELECT * FROM reservations WHERE id = :id');
    $st->execute([':id' => $id]);
    return $st->fetch() ?: null;
}

/** One reservation, joined with item and borrower names, shaped for the browser. */
function reservation_view(PDO $pdo, int $id, int $viewerId): ?array
{
    $st = $pdo->prepare(
        'SELECT r.id, r.item_id, i.name AS item_name, r.user_id, u.name AS borrower_name,
                u.student_id, r.start_date, r.end_date, r.purpose, r.status
         FROM reservations r
         JOIN items i ON i.id = r.item_id
         JOIN users u ON u.id = r.user_id
         WHERE r.id = :id'
    );
    $st->execute([':id' => $id]);
    $row = $st->fetch();
    return $row ? shape_reservation($row, $viewerId) : null;
}

function shape_reservation(array $row, int $viewerId): array
{
    return [
        'id'            => (int) $row['id'],
        'item_id'       => (int) $row['item_id'],
        'item_name'     => $row['item_name'],
        'borrower_name' => $row['borrower_name'],
        'student_id'    => $row['student_id'],
        'start_date'    => $row['start_date'],
        'end_date'      => $row['end_date'],
        'purpose'       => $row['purpose'],
        'status'        => $row['status'],
        'mine'          => (int) $row['user_id'] === $viewerId,
    ];
}
