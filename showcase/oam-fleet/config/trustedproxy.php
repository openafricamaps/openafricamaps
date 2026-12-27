<?php

declare(strict_types=1);

return [
    // Le proxy en https placé devant l'application : son adresse, ou « * » s'il
    // est le seul à pouvoir l'appeler. Vide, l'application est appelée en direct.
    'proxies' => env('TRUSTED_PROXIES'),
];
