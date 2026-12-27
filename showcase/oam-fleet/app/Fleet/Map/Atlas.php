<?php

declare(strict_types=1);

namespace App\Fleet\Map;

use Illuminate\Support\Facades\Cache;
use OpenAfricaMaps\Laravel\Coordinate;
use OpenAfricaMaps\Laravel\Exceptions\OamException;
use OpenAfricaMaps\Laravel\OamClient;

/** Des mots pour un point : le quartier, et un repère que les gens connaissent. */
final readonly class Atlas
{
    public function __construct(private OamClient $oam) {}

    /** Par exemple « Missira, à 40 m au nord de Yossy et Frère ». Rien si le service ne répond pas. */
    public function describe(Coordinate $point): ?string
    {
        // À quarante mètres près, les mots sont les mêmes : on ne redemande pas.
        $key = sprintf('place:%.4F:%.4F', round($point->latitude * 2500) / 2500, round($point->longitude * 2500) / 2500);
        if (is_string($known = Cache::get($key))) {
            return $known;
        }
        try {
            $answer = $this->oam->reverse($point, lang: 'fr')->data;
        } catch (OamException) {
            return null;
        }
        $quarter = $answer->locality?->name;
        $landmark = $answer->landmark;
        $words = match (true) {
            $landmark === null => $quarter ?? $answer->plusCode->local,
            // Le repère est le lieu lui-même : « près de » serait faux.
            $landmark->distanceMeters < 20 => implode(', ', array_filter([$quarter, $landmark->name])),
            default => ($quarter === null ? '' : "{$quarter}, ").'à '.self::round($landmark->distanceMeters).' m '.self::side($landmark->direction).$landmark->name,
        };
        $words = mb_strimwidth(mb_strtoupper(mb_substr($words, 0, 1)).mb_substr($words, 1), 0, 160, '…');
        Cache::put($key, $words, now()->addDays(30));

        return $words;
    }

    private static function round(int|float $meters): int
    {
        return (int) (round($meters / 10) * 10);
    }

    private static function side(?string $direction): string
    {
        return match ($direction) {
            'N' => 'au nord de ', 'S' => 'au sud de ', 'E' => 'à l’est de ', 'W' => 'à l’ouest de ',
            'NE' => 'au nord-est de ', 'NW' => 'au nord-ouest de ', 'SE' => 'au sud-est de ', 'SW' => 'au sud-ouest de ',
            default => 'de ',
        };
    }
}
