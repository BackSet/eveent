/**
 * Utilidades de invitaciones por enlace/QR: URL pública, retorno tras registrarse,
 * plaza del invitado sin cuenta (código de cancelación) y archivo de calendario.
 */

import { APP_NAME } from "@/lib/brand";

const PENDING_INVITE_KEY = "event:pendingInvite";
const GUEST_PLAZAS_KEY = "event:guestPlazas";

export function inviteUrl(token: string): string {
  return `${window.location.origin}/i/${encodeURIComponent(token)}`;
}

export function inviteShareText(titulo: string, url: string): string {
  return `¿Vienes a jugar? ${titulo}. Confirma aquí: ${url}`;
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

// ── Votación de horarios por enlace ──

const VOTANTE_TOKEN_KEY = "event:votanteToken";

export function votacionUrl(token: string): string {
  return `${window.location.origin}/v/${encodeURIComponent(token)}`;
}

export function votacionShareText(titulo: string, url: string): string {
  return `${titulo} Vota los horarios que te sirven: ${url}`;
}

/** Identificador aleatorio de este navegador para poder cambiar el voto sin cuenta. */
export function getVotanteToken(): string {
  try {
    let t = localStorage.getItem(VOTANTE_TOKEN_KEY);
    if (!t) {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      t = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(VOTANTE_TOKEN_KEY, t);
    }
    return t;
  } catch {
    return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
  }
}

const VOTO_NOMBRE_KEY = "event:votanteNombre";

export function getVotanteNombre(): string {
  try {
    return localStorage.getItem(VOTO_NOMBRE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveVotanteNombre(nombre: string) {
  try {
    localStorage.setItem(VOTO_NOMBRE_KEY, nombre);
  } catch {
    /* ignorar */
  }
}

/** Mis opciones votadas sin cuenta, por token de votación (el servidor no las devuelve al recargar). */
const VOTOS_KEY = "event:votosPublicos";

export function getVotoPublico(token: string): number[] {
  try {
    const all = JSON.parse(localStorage.getItem(VOTOS_KEY) ?? "{}");
    return Array.isArray(all?.[token]) ? all[token] : [];
  } catch {
    return [];
  }
}

export function saveVotoPublico(token: string, opcionIds: number[]) {
  try {
    const all = JSON.parse(localStorage.getItem(VOTOS_KEY) ?? "{}") || {};
    all[token] = opcionIds;
    localStorage.setItem(VOTOS_KEY, JSON.stringify(all));
  } catch {
    /* ignorar */
  }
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
    return path && (path.startsWith("/i/") || path.startsWith("/v/")) ? path : null;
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
    `PRODID:-//${APP_NAME}//Convocatorias//ES`,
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

/** "Quedan 3 h para confirmar", "Quedan 2 días para votar"… o null si no hay límite o ya pasó. */
export function deadlineCountdown(limite?: string | null, accion = "confirmar", now: Date = new Date()): string | null {
  const queda = tiempoRestante(limite, now);
  return queda && `${/^1 /.test(queda) ? "Queda" : "Quedan"} ${queda} para ${accion}`;
}

function tiempoRestante(limite: string | null | undefined, now: Date): string | null {
  if (!limite) return null;
  const ms = new Date(limite).getTime() - now.getTime();
  if (ms <= 0) return null;
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${Math.max(1, min)} min`;
  const horas = Math.round(min / 60);
  if (horas < 48) return `${horas} h`;
  return `${Math.round(horas / 24)} días`;
}
