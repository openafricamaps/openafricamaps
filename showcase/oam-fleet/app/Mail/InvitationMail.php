<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

final class InvitationMail extends Mailable
{
    public function __construct(public readonly string $from_name, public readonly string $organization, public readonly string $link) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "{$this->from_name} vous invite dans {$this->organization}");
    }

    public function content(): Content
    {
        return new Content(text: 'mail.invitation');
    }
}
