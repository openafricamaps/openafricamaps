<?php

declare(strict_types=1);

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

/** Les dates, les durées et les distances, en français et à l'heure de l'organisation. */
final class Say
{
    public static function zone(): string
    {
        return Auth::user()?->organization->timezone ?? 'UTC';
    }

    public static function now(): CarbonImmutable
    {
        return CarbonImmutable::now(self::zone());
    }

    public static function time(CarbonImmutable $at): string
    {
        return $at->setTimezone(self::zone())->format('H:i');
    }

    /** « aujourd’hui », « hier », puis la date. */
    public static function day(CarbonImmutable $at): string
    {
        $at = $at->setTimezone(self::zone())->locale('fr');

        return match (true) {
            $at->isToday() => 'aujourd’hui',
            $at->isYesterday() => 'hier',
            default => $at->isCurrentYear() ? $at->isoFormat('D MMM') : $at->isoFormat('D MMM YYYY'),
        };
    }

    public static function moment(CarbonImmutable $at): string
    {
        return self::day($at).' à '.self::time($at);
    }

    public static function ago(CarbonImmutable $at): string
    {
        $seconds = max(0, CarbonImmutable::now()->getTimestamp() - $at->getTimestamp());

        return $seconds < 60 ? 'à l’instant' : 'il y a '.self::duration($seconds);
    }

    public static function duration(int $seconds): string
    {
        $minutes = (int) round($seconds / 60);

        return match (true) {
            $minutes < 1 => 'moins d’une minute',
            $minutes < 60 => "{$minutes} min",
            $minutes < 1440 => sprintf('%d h %02d', intdiv($minutes, 60), $minutes % 60),
            default => intdiv($minutes, 1440).' j',
        };
    }

    /** Un cumul : au-delà d'un jour, des heures restent des heures. */
    public static function hours(int $seconds): string
    {
        $minutes = (int) round($seconds / 60);

        return $minutes < 60 ? "{$minutes} min" : sprintf('%d h %02d', intdiv($minutes, 60), $minutes % 60);
    }

    public static function distance(int $meters): string
    {
        return $meters < 1000
            ? (round($meters / 10) * 10).' m'
            : self::number($meters / 1000, $meters < 100_000 ? 1 : 0).' km';
    }

    public static function number(int|float $number, int $decimals = 0): string
    {
        return number_format($number, $decimals, ',', ' ');
    }

    public static function initials(string $name): string
    {
        $words = explode(' ', Str::squish($name));

        return Str::upper(mb_substr($words[0], 0, 1).(count($words) > 1 ? mb_substr($words[count($words) - 1], 0, 1) : ''));
    }
}
