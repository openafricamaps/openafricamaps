<?php

declare(strict_types=1);

/** Crée la base des tests si elle manque, sur le même serveur que celle de `.env`. */
require __DIR__.'/../vendor/autoload.php';

(static function (): void {
    $file = is_file(__DIR__.'/../.env') ? Dotenv\Dotenv::parse((string) file_get_contents(__DIR__.'/../.env')) : [];
    $read = static fn (string $name, string $default): string => getenv($name) ?: ($file[$name] ?? $default);
    $name = getenv('DB_DATABASE') ?: 'oam_fleet_test';
    if (! str_ends_with($name, '_test')) {
        exit("La base des tests doit finir par _test : « {$name} » serait vidée.\n");
    }
    $pdo = new PDO(
        sprintf('pgsql:host=%s;port=%s;dbname=postgres', $read('DB_HOST', '127.0.0.1'), $read('DB_PORT', '5544')),
        $read('DB_USERNAME', 'oam_fleet'),
        $read('DB_PASSWORD', 'oam_fleet'),
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION],
    );
    $known = $pdo->prepare('select 1 from pg_database where datname = ?');
    $known->execute([$name]);
    if ($known->fetchColumn() === false) {
        $pdo->exec('create database "'.str_replace('"', '""', $name).'"');
    }
})();
