<?php
declare(strict_types=1);
require __DIR__ . '/../../src/bootstrap.php';

// Who am I, and what is my CSRF token? Safe to call logged out.
$user = api_init(['GET'], requireLogin: false);

json_out(200, [
    'user' => $user ? public_user($user) : null,
    'csrf' => csrf_token(),
]);
