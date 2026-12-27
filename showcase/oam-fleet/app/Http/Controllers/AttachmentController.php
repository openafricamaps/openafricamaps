<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Attachment;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** `Attachment` ne trouve que les fichiers de l'organisation : un identifiant d'ailleurs donne 404. */
final class AttachmentController
{
    public function __invoke(Attachment $attachment): StreamedResponse
    {
        abort_unless(Storage::exists($attachment->path), 404);

        return Storage::response($attachment->path, $attachment->name, [
            'Content-Type' => $attachment->mime,
            'Cache-Control' => 'private, max-age=300',
        ], str_starts_with($attachment->mime, 'image/') || $attachment->mime === 'application/pdf' ? 'inline' : 'attachment');
    }
}
