<?php

declare(strict_types=1);

namespace App\Livewire;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Contracts\View\View;
use Illuminate\Support\Str;
use Livewire\Attributes\Title;
use Livewire\Attributes\Url;
use Livewire\Component;
use Livewire\WithPagination;

#[Title('Journal')]
final class JournalPage extends Component
{
    use WithPagination;

    #[Url(as: 'personne')]
    public string $userId = '';

    public function updated(): void
    {
        $this->resetPage();
    }

    public function render(): View
    {
        return view('livewire.journal-page', [
            'entries' => AuditLog::query()->when(Str::isUuid($this->userId), fn ($query) => $query->where('user_id', $this->userId))->latest('id')->paginate(40),
            'people' => User::query()->orderBy('name')->get(),
        ]);
    }
}
