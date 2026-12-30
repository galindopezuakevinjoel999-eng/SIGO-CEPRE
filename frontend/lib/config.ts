import 'server-only';

/**
 * URL del backend Laravel. Solo la usa el servidor de Next.js: el navegador
 * habla únicamente con el frontend (/api/... y /auth/...), así no hace falta
 * CORS ni exponer el token. Definida en .env.local (ver .env.local.example).
 */
export const API_URL = (process.env.API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
