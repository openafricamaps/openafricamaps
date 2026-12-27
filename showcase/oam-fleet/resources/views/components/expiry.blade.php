@props(['document'])
@php
    $days = $document->expires_on === null ? null : (int) \App\Support\Say::now()->startOfDay()->diffInDays($document->expires_on->shiftTimezone(\App\Support\Say::zone()));
@endphp
<span @class(['inline-flex items-center gap-1.5 whitespace-nowrap', 'text-lost font-medium' => $days !== null && $days < 0, 'text-idling font-medium' => $days !== null && $days >= 0 && $days <= 30, 'text-soft' => $days === null || $days > 30])>
    @if ($days !== null && $days <= 30)<flux:icon :icon="$days < 0 ? 'exclamation-circle' : 'clock'" variant="micro" class="size-4" />@endif
    {{ match (true) { $days === null => 'Sans échéance', $days < 0 => 'Expiré depuis '.abs($days).' j', $days === 0 => 'Expire aujourd’hui', $days <= 30 => "Dans {$days} j", default => $document->expires_on->locale('fr')->isoFormat('D MMM YYYY') } }}
</span>
