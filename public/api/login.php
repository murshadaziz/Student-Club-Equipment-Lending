<?php
declare(strict_types=1);
require __DIR__ . '/../../src/bootstrap.php';

api_init(['POST'], requireLogin: false);

[$clean, $errors] = validate_login_input(read_json());
if ($errors) {
    throw new ApiException(422, 'Please fix the highlighted fields.', 'validation', $errors);
}

$st = db()->prepare('SELECT id, name, email, student_id, role, password_hash FROM users WHERE email = :email');
$st->execute([':email' => $clean['email']]);
$row = $st->fetch();

// Always run password_verify so response time does not reveal whether the email exists.
$hash = $row['password_hash'] ?? password_hash('not-a-real-password', PASSWORD_DEFAULT);
$ok = password_verify($clean['password'], $hash) && $row !== false;

if (!$ok) {
    throw new ApiException(401, 'Email or password is incorrect.', 'bad_credentials');
}

session_regenerate_id(true);          // new session id on login (stops session fixation)
$_SESSION['uid'] = (int) $row['id'];
unset($_SESSION['csrf']);             // new CSRF token for the new session

json_out(200, ['user' => public_user($row), 'csrf' => csrf_token()]);
