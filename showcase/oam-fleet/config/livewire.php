<?php

declare(strict_types=1);

// Seulement ce qui change des valeurs de Livewire.
return [
    'navigate' => ['show_progress_bar' => true, 'progress_bar_color' => '#3aa7b5'],
    'temporary_file_upload' => [
        'disk' => 'local',
        'rules' => ['required', 'file', 'max:8192', 'mimes:jpg,jpeg,png,webp,pdf'],
        'directory' => 'livewire-tmp',
        'middleware' => 'throttle:60,1',
        'preview_mimes' => ['png', 'jpg', 'jpeg', 'webp'],
        'max_upload_time' => 5,
        'cleanup' => true,
    ],
];
