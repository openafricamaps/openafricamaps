<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class StorePositionsRequest extends FormRequest
{
    /** @return array<string, ValidationRule|array<mixed>|string> */
    public function rules(): array
    {
        return [
            'positions' => ['required', 'array', 'list', 'min:1', 'max:500'],
            'positions.*.recorded_at' => ['required', 'date'],
            'positions.*.latitude' => ['required', 'numeric', 'between:-90,90'],
            'positions.*.longitude' => ['required', 'numeric', 'between:-180,180'],
            'positions.*.speed' => ['nullable', 'numeric', 'between:0,300'],
            'positions.*.heading' => ['nullable', 'numeric', 'between:0,360'],
            'positions.*.ignition' => ['nullable', 'boolean:strict'],
            'positions.*.accuracy' => ['nullable', 'numeric', 'between:0,10000'],
        ];
    }
}
