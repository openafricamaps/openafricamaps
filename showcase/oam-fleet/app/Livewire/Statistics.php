<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Fleet\Statistics as Numbers;
use Illuminate\Contracts\View\View;
use Livewire\Attributes\Title;
use Livewire\Attributes\Url;
use Livewire\Component;

#[Title('Statistiques')]
final class Statistics extends Component
{
    #[Url(as: 'jours')]
    public int $days = 7;

    public function render(): View
    {
        $numbers = new Numbers($this->days);

        return view('livewire.statistics', [
            'from' => $numbers->from,
            'now' => $numbers->totals(),
            'before' => $numbers->totals(before: true),
            'daily' => $numbers->daily(),
            'vehicles' => $numbers->vehicles(),
        ]);
    }
}
