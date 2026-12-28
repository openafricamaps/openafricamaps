@props(['document'])
@php
    $days = $document->expires_on === null ? null : (int) \App\Support\Say::now()->startOfDay()->diffInDays($document->expires_on->shiftTimezone(\App\Support\Say::zone()));
    [$color, $icon] = match (true) { $days === null => ['zinc', 'minus'], $days < 0 => ['red', 'exclamation-circle'], $days <= 30 => ['amber', 'clock'], default => ['zinc', 'calendar-days'] };
@endphp
<flux:badge size="sm" :$color :$icon inset="top bottom">{{ match (true) { $days === null => 'Sans échéance', $days < 0 => 'Expiré depuis '.abs($days).' j', $days === 0 => 'Expire aujourd’hui', $days <= 30 => "Dans {$days} j", default => $document->expires_on->locale('fr')->isoFormat('D MMM YYYY') } }}</flux:badge>
