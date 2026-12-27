const LOCALE = "es-ES"

export function formatDateTime(date: string | Date | null): string {
  if (!date) return "--"
  return `${formatDia(date)}, ${formatTime(date)}`
}

export function formatDate(date: string | Date | null): string {
  if (!date) return "--"
  return new Date(date).toLocaleDateString(LOCALE, { dateStyle: "medium" })
}

export function formatTime(date: string | Date | null): string {
  if (!date) return "--:--"
  return new Date(date).toLocaleTimeString(LOCALE, { timeStyle: "short", hour12: false })
}

export function formatTimeOnly(timeStr: string | null | undefined): string {
  if (!timeStr) return "--:--"
  return timeStr.slice(0, 5)
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "Jue 14 ene", o "Hoy" / "Mañana" si toca. */
export function formatDia(date: string | Date | null | undefined, now = new Date()): string {
  if (!date) return "Sin fecha"
  const d = new Date(date)
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(d) - start(now)) / 86_400_000)
  if (diff === 0) return "Hoy"
  if (diff === 1) return "Mañana"
  const weekday = d.toLocaleDateString(LOCALE, { weekday: "short" }).replace(".", "")
  const month = d.toLocaleDateString(LOCALE, { month: "short" }).replace(".", "")
  const year = d.getFullYear() !== now.getFullYear() && Math.abs(diff) > 180 ? ` ${d.getFullYear()}` : ""
  return `${capitalize(weekday)} ${d.getDate()} ${month}${year}`
}

/** "Jueves 14 de enero". */
export function formatDiaLargo(date: string | Date | null | undefined): string {
  if (!date) return "Sin fecha"
  return capitalize(new Date(date).toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" }).replace(",", ""))
}
