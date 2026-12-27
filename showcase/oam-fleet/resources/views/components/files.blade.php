@props(['files', 'label' => 'Photos ou PDF'])
<flux:field>
    <flux:label>{{ $label }}</flux:label>
    <flux:description>Cinq fichiers au plus, de {{ intdiv(min(8 << 20, (int) Illuminate\Http\UploadedFile::getMaxFilesize()), 1 << 20) }} Mo chacun.</flux:description>
    <input type="file" wire:model="files" multiple accept=".pdf,image/jpeg,image/png,image/webp" class="w-full rounded-md border border-line bg-surface text-sm file:me-3 file:min-h-10 file:border-0 file:bg-petrol-soft file:px-3 file:font-medium file:text-ink">
    <p wire:loading wire:target="files" class="text-sm text-soft">Envoi du fichier…</p>
    @if ($files !== [])<ul class="text-sm text-soft">@foreach ($files as $file)<li>{{ $file->getClientOriginalName() }}</li>@endforeach</ul>@endif
    <flux:error name="files" />
</flux:field>
