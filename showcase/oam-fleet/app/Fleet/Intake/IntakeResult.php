<?php

declare(strict_types=1);

namespace App\Fleet\Intake;

/** Ce que le boîtier apprend de son envoi. */
final readonly class IntakeResult
{
    /** @param  list<array{index: int, reason: string}>  $rejected */
    public function __construct(
        public int $stored,
        public int $duplicates,
        public array $rejected,
    ) {}
}
