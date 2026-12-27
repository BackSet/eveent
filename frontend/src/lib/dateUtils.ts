/** ISO local sin Z para el backend (YYYY-MM-DDTHH:mm:ss). */
export function toLocalISOString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** datetime-local value (YYYY-MM-DDTHH:mm). */
export function toDateTimeLocalValue(date: Date): string {
  return toLocalISOString(date).slice(0, 16);
}

/** Si el cierre era "3 h antes" del partido, lo sigue siendo al cambiar la hora. Una fecha puesta a mano no se toca. */
export function moverLimite(limite: string, antes: string, ahora: string): string {
  const [l, a, n] = [limite, antes, ahora].map((f) => new Date(f).getTime());
  const relativo = [1, 3, 24].some((h) => a - l === h * 3_600_000);
  return relativo && !Number.isNaN(n) ? toDateTimeLocalValue(new Date(n - (a - l))) : limite;
}
