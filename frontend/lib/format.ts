/** Formatos para Perú (es-PE), en la hora de Lima. */

const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const number = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 });

export const formatMoney = (value: number | null | undefined) => (value == null ? '—' : money.format(value));

export const formatNumber = (value: number | null | undefined) => (value == null ? '—' : number.format(value));

/** "2026-09-07" o ISO → "07/09/2026". Las fechas sin hora no se desplazan por zona horaria. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const onlyDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(onlyDate ? `${value}T12:00:00` : value);
  return date.toLocaleDateString('es-PE', { timeZone: onlyDate ? undefined : 'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** "08:00:00" → "08:00". */
export const formatTime = (value: string | null | undefined) => (value ? value.slice(0, 5) : '');

/** "2026-08-03" o ISO → "3 de agosto de 2026". */
export function formatLongDate(value: string | null | undefined): string {
  if (!value) return '—';
  const onlyDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(onlyDate ? `${value}T12:00:00` : value);
  return date.toLocaleDateString('es-PE', { timeZone: onlyDate ? undefined : 'America/Lima', day: 'numeric', month: 'long', year: 'numeric' });
}

/** Hoy en Lima, "2026-09-09". */
export const todayInLima = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });

/** "2026-09-09" ± días (sin pasar por zonas horarias). */
export function shiftDate(value: string, days: number): string {
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** "2026-09-09" → "miércoles 9 de septiembre". */
export function formatWeekday(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Fecha válida "YYYY-MM-DD" o null. */
export function isoDateOrNull(value: string | undefined): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
}

/**
 * Campo "date" de Laravel ("2026-09-07T00:00:00.000000Z") → "2026-09-07".
 * Es un día del calendario, no un instante: no se convierte de zona horaria.
 */
export const dateOnly = (value: string | null | undefined) => (value ? value.slice(0, 10) : '');

/** Instante ISO → "YYYY-MM-DD" del día en Lima (para inputs type="date"). */
export function limaDateInput(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleDateString('en-CA', { timeZone: 'America/Lima' }) : '';
}

/** Instante ISO → "YYYY-MM-DDTHH:MM" en Lima (para inputs type="datetime-local"). */
export function limaDateTimeInput(value: string | null | undefined): string {
  if (!value) return '';
  const parts = new Date(value).toLocaleString('sv-SE', { timeZone: 'America/Lima', hour12: false });
  return parts.replace(' ', 'T').slice(0, 16);
}

/** Inicio o fin de un día de Lima (UTC−5, sin horario de verano) como ISO para la API. */
export const limaStartOfDay = (date: string) => (date ? `${date}T00:00:00-05:00` : null);
export const limaEndOfDay = (date: string) => (date ? `${date}T23:59:59-05:00` : null);

/** Días de clase como los guarda la API. */
export const WEEK_DAYS = [
  { value: 'lunes', label: 'Lunes', short: 'Lun' },
  { value: 'martes', label: 'Martes', short: 'Mar' },
  { value: 'miercoles', label: 'Miércoles', short: 'Mié' },
  { value: 'jueves', label: 'Jueves', short: 'Jue' },
  { value: 'viernes', label: 'Viernes', short: 'Vie' },
  { value: 'sabado', label: 'Sábado', short: 'Sáb' },
] as const;

/** ["lunes","miercoles"] → "Lun, Mié". */
export function formatDays(days: string[] | null | undefined): string {
  if (!days || days.length === 0) return '—';
  return days.map((d) => WEEK_DAYS.find((w) => w.value === d)?.short ?? d).join(', ');
}

/** Tamaño de archivo legible: 1536000 → "1,5 MB". */
export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${number.format(Math.max(1, Math.round(bytes / 1024)))} KB`;
  return `${new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`;
}
