<?php
declare(strict_types=1);

/**
 * Server-side validation. Browser validation helps users, but this is the check that counts.
 * Each validator returns [cleanValues, errorsByField].
 */

function today_str(): string
{
    return date('Y-m-d');
}

/** Strict YYYY-MM-DD parser: rejects 2026-02-31, 2026-2-3, arrays, numbers, etc. */
function parse_date(mixed $value): ?string
{
    if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
        return null;
    }
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    $problems = DateTimeImmutable::getLastErrors();
    if ($d === false || ($problems !== false && ($problems['warning_count'] > 0 || $problems['error_count'] > 0))) {
        return null;
    }
    return $d->format('Y-m-d') === $value ? $value : null;
}

/** Positive integer from an int or a digit-only string, else null. */
function parse_id(mixed $value): ?int
{
    if (is_int($value) && $value > 0) {
        return $value;
    }
    if (is_string($value) && ctype_digit($value) && (int) $value > 0) {
        return (int) $value;
    }
    return null;
}

/**
 * Length in characters (not bytes). Uses mbstring when it is installed and falls back to a
 * regex otherwise, so the app does not depend on an optional PHP extension.
 */
function text_length(string $s): int
{
    if (function_exists('mb_strlen')) {
        return mb_strlen($s, 'UTF-8');
    }
    return preg_match_all('/./us', $s) ?: 0;
}

/** Trimmed string within a length range, else null. Invalid UTF-8 is rejected. */
function parse_text(mixed $value, int $min, int $max): ?string
{
    if (!is_string($value) || !preg_match('//u', $value)) {
        return null;
    }
    $t = trim($value);
    $len = text_length($t);
    return ($len >= $min && $len <= $max) ? $t : null;
}

/**
 * Validate the fields of a reservation request.
 * Input keys: item_id, start_date, end_date, purpose.
 */
function validate_reservation_input(array $in): array
{
    $errors = [];
    $clean  = [];

    $itemId = parse_id($in['item_id'] ?? null);
    if ($itemId === null) {
        $errors['item_id'] = 'Choose an item.';
    } else {
        $clean['item_id'] = $itemId;
    }

    $start = parse_date($in['start_date'] ?? null);
    if ($start === null) {
        $errors['start_date'] = 'Enter a valid start date.';
    } elseif ($start < today_str()) {
        $errors['start_date'] = 'Start date cannot be in the past.';
    } else {
        $clean['start_date'] = $start;
    }

    $end = parse_date($in['end_date'] ?? null);
    if ($end === null) {
        $errors['end_date'] = 'Enter a valid end date.';
    } elseif ($start !== null && $end < $start) {
        $errors['end_date'] = 'End date must be on or after the start date.';
    } else {
        $clean['end_date'] = $end;
    }

    $purpose = parse_text($in['purpose'] ?? null, 5, 200);
    if ($purpose === null) {
        $errors['purpose'] = 'Describe the purpose in 5 to 200 characters.';
    } else {
        $clean['purpose'] = $purpose;
    }

    return [$clean, $errors];
}

/** Validate login input. */
function validate_login_input(array $in): array
{
    $errors = [];
    $email = parse_text($in['email'] ?? null, 3, 120);
    if ($email === null || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $errors['email'] = 'Enter a valid email address.';
    }
    $password = $in['password'] ?? null;
    if (!is_string($password) || $password === '' || strlen($password) > 200) {
        $errors['password'] = 'Enter your password.';
    }
    return [['email' => $email, 'password' => $password], $errors];
}