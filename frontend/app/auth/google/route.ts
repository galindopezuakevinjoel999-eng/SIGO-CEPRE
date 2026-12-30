import { redirect } from 'next/navigation';

import { API_URL } from '@/lib/config';

/** Inicio de sesión con Google: el backend redirige a Google y vuelve a /auth/callback. */
export function GET() {
  redirect(`${API_URL}/api/auth/google`);
}
