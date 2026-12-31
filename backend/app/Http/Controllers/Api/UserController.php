<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index(Request $request)
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $query = User::query()
            ->when($request->filled('role'), fn ($q) => $q->where('role', $request->input('role')))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->input('status')))
            ->when($request->filled('q'), function ($q) use ($request) {
                $term = '%'.trim((string) $request->input('q')).'%';
                $q->where(fn ($q) => $q->where('name', 'like', $term)->orWhere('email', 'like', $term)->orWhere('dni', 'like', $term));
            });

        // ?per_page (hasta 100) para listas de selección, p. ej. los docentes de un horario.
        $perPage = min(max($request->integer('per_page', 20), 1), 100);

        return response()->json($query->orderBy('name')->paginate($perPage));
    }

    public function store(Request $request)
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'min:2'],
            'email' => ['required', 'email', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'role' => ['required', Rule::in([User::ROLE_ADMIN, User::ROLE_ESTUDIANTE, User::ROLE_DOCENTE, User::ROLE_COORDINADOR])],
            'dni' => ['nullable', 'string', Rule::unique('users', 'dni')],
            'phone' => ['nullable', 'string'],
            'photo_url' => ['nullable', 'string'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ]);

        $data['password'] = Hash::make($data['password']);
        $data['profile_completed'] = ! empty($data['dni']) && ! empty($data['phone']) && ! empty($data['name']);

        $user = User::create($data);

        return response()->json($user, 201);
    }

    public function show(Request $request, User $user)
    {
        if (! $request->user()->isAdmin() && $request->user()->id !== $user->id) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        return response()->json($user);
    }

    public function update(Request $request, User $user)
    {
        if (! $request->user()->isAdmin() && $request->user()->id !== $user->id) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $rules = [
            'name' => ['nullable', 'string', 'min:2'],
            'email' => ['nullable', 'email', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:8'],
            'dni' => ['nullable', 'string', Rule::unique('users', 'dni')->ignore($user->id)],
            'phone' => ['nullable', 'string'],
            'photo_url' => ['nullable', 'string'],
        ];

        // Rol y estado (activo/inactivo) los cambia solo administración.
        if ($request->user()->isAdmin()) {
            $rules['role'] = ['nullable', Rule::in([User::ROLE_ADMIN, User::ROLE_ESTUDIANTE, User::ROLE_DOCENTE, User::ROLE_COORDINADOR])];
            $rules['status'] = ['nullable', Rule::in(['active', 'inactive'])];
        }

        $data = $request->validate($rules);

        // Evita que el administrador se quite el acceso a sí mismo.
        if ($request->user()->is($user)) {
            if (isset($data['status']) && $data['status'] !== 'active') {
                return response()->json(['message' => 'No puedes desactivar tu propia cuenta.', 'errors' => ['status' => ['No puedes desactivar tu propia cuenta.']]], 422);
            }
            if (isset($data['role']) && $data['role'] !== $user->role) {
                return response()->json(['message' => 'No puedes cambiar tu propio rol.', 'errors' => ['role' => ['No puedes cambiar tu propio rol.']]], 422);
            }
        }

        if (! empty($data['password'])) {
            $data['password'] = Hash::make($data['password']);
        } else {
            unset($data['password']);
        }

        if (! empty($data['role']) && ! $request->user()->isAdmin()) {
            unset($data['role']);
        }

        if (! empty($data['dni']) && $user->dni) {
            $data['dni'] = $user->dni;
        }

        $user->update($data);

        // Una cuenta desactivada pierde sus sesiones abiertas.
        if ($user->wasChanged('status') && $user->status !== 'active') {
            $user->tokens()->delete();
        }

        return response()->json($user);
    }

    public function destroy(Request $request, User $user)
    {
        if (! $request->user()->isAdmin()) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        if ($request->user()->id === $user->id) {
            return response()->json(['message' => 'No puedes eliminar tu propia cuenta'], 422);
        }

        $user->delete();

        return response()->json(['success' => true]);
    }
}
