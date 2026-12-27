@props(['presence', 'label' => true])
<span {{ $attributes->class('inline-flex items-center gap-2 whitespace-nowrap') }}><i class="sign sign-{{ $presence->value }}" aria-hidden="true"></i><span @class(['sr-only' => ! $label])>{{ $presence->label() }}</span></span>
