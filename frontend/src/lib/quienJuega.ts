import type { ConfiguracionRecurrente, Convocatoria, Opcion } from "@/types";

/** Quién organiza un partido, contra quién y quién puede entrar. Igual para partidos sueltos y fijos. */
export interface QuienJuega {
  /** El grupo de quien crea el partido. */
  grupo: Opcion | null;
  contraOtro: boolean;
  /** Vacío mientras no se sepa. Con más de uno, juegan más de dos grupos. */
  rivales: Opcion[];
  /** null: lo habitual, privado si hay grupo y público si no. */
  publico: boolean | null;
  /** Con cuenta, para un partido privado sin grupo. */
  invitados: Opcion[];
}

export const SIN_NADIE: QuienJuega = { grupo: null, contraOtro: false, rivales: [], publico: null, invitados: [] };

export const esEntreGrupos = (q: QuienJuega) => !!q.grupo && q.contraOtro;
export const esPublico = (q: QuienJuega) => q.publico ?? !q.grupo;
export const equiposDe = (q: QuienJuega) => (esEntreGrupos(q) ? Math.max(2, 1 + q.rivales.length) : 1);

/** Solo se puede entrar con una invitación que todavía hay que mandar. */
export const hayQueInvitar = (q: QuienJuega) => !esPublico(q) && (!q.grupo || (esEntreGrupos(q) && q.rivales.length === 0));

/** Lo que espera el servidor. `plazas` son las de toda la cancha; con equipos por grupo se guardan las de cada uno. */
export function quienParaGuardar(q: QuienJuega, plazas: number) {
  const entreGrupos = esEntreGrupos(q);
  return {
    tipoInvitacion: esPublico(q) ? "ABIERTA" : q.grupo ? "GRUPO" : "MANUAL",
    modoFormacion: entreGrupos ? "EQUIPOS_POR_GRUPO" : "BALANCEADO",
    grupoId: entreGrupos ? null : q.grupo?.id ?? null,
    grupoEquipoIds: entreGrupos ? [q.grupo!.id, ...q.rivales.map((r) => r.id)] : [],
    invitadoIds: !q.grupo && !esPublico(q) ? q.invitados.map((p) => p.id) : [],
    cupoMaximo: plazas > 0 ? Math.max(1, Math.floor(plazas / equiposDe(q))) : 0,
  };
}

/** Plazas de todo el partido, sumando las de cada grupo. 0 = sin límite. */
export function plazasTotales(c: Pick<Convocatoria, "cupoMaximo" | "modoFormacion" | "gruposEquipo">): number {
  const cupo = c.cupoMaximo ?? 0;
  return c.modoFormacion === "EQUIPOS_POR_GRUPO" ? cupo * Math.max(2, c.gruposEquipo?.length ?? 0) : cupo;
}

export function quienDePartido(c: Convocatoria): QuienJuega {
  const grupos = [...(c.gruposEquipo ?? []).map((g) => ({ id: g.grupoId, nombre: g.grupoNombre })), ...(c.rivalesPendientes ?? [])];
  return deGrupos(c, grupos, c.grupoId ? { id: c.grupoId, nombre: c.grupoNombre ?? "" } : null);
}

export function quienDeRegla(r: ConfiguracionRecurrente): QuienJuega {
  return {
    ...deGrupos(r, r.gruposEquipo ?? [], r.grupoDestinoId ? { id: r.grupoDestinoId, nombre: r.grupoDestinoNombre ?? "" } : null),
    invitados: r.invitados ?? [],
  };
}

function deGrupos(p: Pick<Convocatoria, "modoFormacion" | "tipoInvitacion">, grupos: Opcion[], grupo: Opcion | null): QuienJuega {
  const contraOtro = p.modoFormacion === "EQUIPOS_POR_GRUPO";
  return {
    grupo: contraOtro ? grupos[0] ?? null : grupo,
    contraOtro,
    rivales: contraOtro ? grupos.slice(1) : [],
    publico: p.tipoInvitacion === "ABIERTA",
    invitados: [],
  };
}

/** «Los Lunes contra Los Tigres», o quién busca rival. Nada si no es entre grupos. */
export function enfrentamiento(p: Pick<Convocatoria, "modoFormacion" | "rivalesPendientes"> & { gruposEquipo?: { nombre?: string; grupoNombre?: string }[] }): string | null {
  const nombres = (p.gruposEquipo ?? []).map((g) => g.grupoNombre ?? g.nombre);
  if (p.modoFormacion !== "EQUIPOS_POR_GRUPO" || nombres.length === 0) return null;
  if (nombres.length > 1) return nombres.join(" contra ");
  const pendiente = p.rivalesPendientes?.[0];
  return pendiente ? `${nombres[0]} contra ${pendiente.nombre}, por confirmar` : `${nombres[0]} busca rival`;
}
