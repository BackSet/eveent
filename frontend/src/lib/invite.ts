/**
 * Utilidades de invitaciones por enlace/QR: URL pública, retorno tras registrarse,
 * plaza del invitado sin cuenta (código de cancelación) y archivo de calendario.
 */

const PENDING_INVITE_KEY = "event:pendingInvite";
const GUEST_PLAZAS_KEY = "event:guestPlazas";

export function inviteUrl(token: string): string {
  return `${window.location.origin}/i/${encodeURIComponent(token)}`;
}

export function inviteShareText(titulo: string, url: string): string {
  return `¡Te invito a "${titulo}"! Confirma aquí si vienes: ${url}`;
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

// ── Volver a la invitación después de iniciar sesión / registrarse ──

export function setPendingInvite(path: string) {
  try {
    sessionStorage.setItem(PENDING_INVITE_KEY, path);
  } catch {
    /* almacenamiento no disponible (modo privado) */
  }
}

/** Devuelve (y olvida) la invitación pendiente, si la hay. */
export function takePendingInvite(): string | null {
  try {
    const path = sessionStorage.getItem(PENDING_INVITE_KEY);
    sessionStorage.removeItem(PENDING_INVITE_KEY);
    return path && path.startsWith("/i/") ? path : null;
  } catch {
    return null;
  }
}

// ── Plaza del invitado sin cuenta (solo en este dispositivo) ──

export interface GuestPlaza {
  asistenciaId: number;
  codigo: string;
  nombre: string;
  estado: string;
}

function readPlazas(): Record<string, GuestPlaza> {
  try {
    const raw = localStorage.getItem(GUEST_PLAZAS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writePlazas(plazas: Record<string, GuestPlaza>) {
  try {
    localStorage.setItem(GUEST_PLAZAS_KEY, JSON.stringify(plazas));
  } catch {
    /* ignorar */
  }
}

export function getGuestPlaza(token: string): GuestPlaza | null {
  return readPlazas()[token] ?? null;
}

export function saveGuestPlaza(token: string, plaza: GuestPlaza) {
  writePlazas({ ...readPlazas(), [token]: plaza });
}

export function removeGuestPlaza(token: string) {
  const plazas = readPlazas();
  delete plazas[token];
  writePlazas(plazas);
}

// ── Añadir al calendario (.ics generado en el navegador) ──

function icsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

export function downloadIcs(evento: {
  titulo: string;
  fechaHora: string;
  duracionMinutos?: number | null;
  lugar?: string | null;
  descripcion?: string | null;
  url?: string;
}) {
  const start = new Date(evento.fechaHora);
  const end = new Date(start.getTime() + (evento.duracionMinutos || 90) * 60_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Event//Convocatorias//ES",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${start.getTime()}-${Math.random().toString(36).slice(2)}@event`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEscape(evento.titulo)}`,
    evento.lugar ? `LOCATION:${icsEscape(evento.lugar)}` : "",
    evento.descripcion || evento.url
      ? `DESCRIPTION:${icsEscape([evento.descripcion, evento.url].filter(Boolean).join("\n\n"))}`
      : "",
    evento.url ? `URL:${evento.url}` : "",
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape(evento.titulo)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${evento.titulo.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "partido"}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** "Cierra en 3 h", "Cierra en 2 días"… o null si no hay límite o ya pasó. */
export function deadlineCountdown(limite?: string | null, now: Date = new Date()): string | null {
  if (!limite) return null;
  const ms = new Date(limite).getTime() - now.getTime();
  if (ms <= 0) return null;
  const min = Math.round(ms / 60_000);
  if (min < 60) return `Cierra en ${Math.max(1, min)} min`;
  const horas = Math.round(min / 60);
  if (horas < 48) return `Cierra en ${horas} h`;
  return `Cierra en ${Math.round(horas / 24)} días`;
}
