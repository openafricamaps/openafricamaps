<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Fleet\Statistics;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class StatisticsExportController
{
    public function __invoke(Request $request): StreamedResponse
    {
        $numbers = new Statistics($request->integer('jours'));

        return response()->streamDownload(function () use ($numbers): void {
            $file = fopen('php://output', 'w');
            // Pour qu'Excel lise les accents.
            fwrite($file, "\u{FEFF}");
            fputcsv($file, ['Véhicule', 'Plaque', 'Chauffeur', 'Kilomètres', 'Trajets', 'Jours roulés', 'Conduite (min)', 'Pauses (min)', 'Vitesse max (km/h)', 'Excès de vitesse'], ';', escape: '');
            foreach ($numbers->vehicles() as $row) {
                fputcsv($file, array_map(self::plain(...), [
                    $row->vehicle->name, $row->vehicle->plate, $row->vehicle->assignment?->driver->name ?? '',
                    number_format($row->meters / 1000, 1, ',', ''), $row->trips, $row->days,
                    intdiv($row->moving, 60), intdiv($row->paused, 60), $row->fastest, $row->speeding,
                ]), ';', escape: '');
            }
            fclose($file);
        }, "flotte-{$numbers->from->toDateString()}-{$numbers->days}j.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Un nom qui commence par « = » serait une formule pour un tableur. */
    private static function plain(string|int $value): string
    {
        return is_string($value) && preg_match('/^[=+\-@\t\r]/', $value) ? "'{$value}" : (string) $value;
    }
}
