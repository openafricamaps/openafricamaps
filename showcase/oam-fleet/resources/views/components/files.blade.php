@props(['files', 'label' => 'Photos ou PDF'])
<div class="space-y-2">
    <flux:input type="file" wire:model="files" multiple accept=".pdf,image/jpeg,image/png,image/webp" :$label
        :description="'Cinq fichiers au plus, de '.intdiv(min(8 << 20, (int) Illuminate\Http\UploadedFile::getMaxFilesize()), 1 << 20).' Mo chacun.'" />
    <flux:text wire:loading wire:target="files" size="sm">Envoi du fichier…</flux:text>
    @if ($files !== [])<div class="flex flex-wrap gap-1.5">@foreach ($files as $file)<flux:badge size="sm" icon="paper-clip">{{ $file->getClientOriginalName() }}</flux:badge>@endforeach</div>@endif
</div>
