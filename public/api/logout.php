<?php
declare(strict_types=1);
require __DIR__ . '/../../src/bootstrap.php';

api_init(['POST'], requireLogin: false);

unset($_SESSION['uid'], $_SESSION['csrf']);
session_regenerate_id(true);

json_out(200, ['ok' => true, 'csrf' => csrf_token()]);
