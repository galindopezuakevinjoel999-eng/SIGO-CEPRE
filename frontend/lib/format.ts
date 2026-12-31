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
