import type { LucideIcon } from "lucide-react";
import {
  House,
  ClipboardCheck,
  UsersRound,
  Medal,
  UserCog,
  ShieldCheck,
  KeyRound,
  Trophy,
  Goal,
  Volleyball,
  Bike,
  ShoppingBasket,
  Footprints,
  SportShoe,
  CalendarDays,
  Package,
} from "lucide-react";

/** Módulos de permisos (clave estable, sin emojis). */
export const PermissionModuleId = {
  CONVOCATORIAS: "convocatorias",
  GRUPOS: "grupos",
  DEPORTES: "deportes",
  USUARIOS: "usuarios",
  ROLES: "roles",
  OTROS: "otros",
} as const;

export type PermissionModuleId =
  (typeof PermissionModuleId)[keyof typeof PermissionModuleId];

export interface PermissionModuleMeta {
  id: PermissionModuleId;
  label: string;
  icon: LucideIcon;
}

export const PERMISSION_MODULES: Record<PermissionModuleId, PermissionModuleMeta> = {
  [PermissionModuleId.CONVOCATORIAS]: {
    id: PermissionModuleId.CONVOCATORIAS,
    label: "Partidos",
    icon: CalendarDays,
  },
  [PermissionModuleId.GRUPOS]: {
    id: PermissionModuleId.GRUPOS,
    label: "Grupos de jugadores",
    icon: UsersRound,
  },
  [PermissionModuleId.DEPORTES]: {
    id: PermissionModuleId.DEPORTES,
    label: "Deportes y posiciones",
    icon: Medal,
  },
  [PermissionModuleId.USUARIOS]: {
    id: PermissionModuleId.USUARIOS,
    label: "Usuarios",
    icon: UserCog,
  },
  [PermissionModuleId.ROLES]: {
    id: PermissionModuleId.ROLES,
    label: "Roles",
    icon: ShieldCheck,
  },
  [PermissionModuleId.OTROS]: {
    id: PermissionModuleId.OTROS,
    label: "Otros permisos",
    icon: Package,
  },
};

export function getPermissionModuleId(clave: string): PermissionModuleId {
  const c = clave.toLowerCase();
  if (
    c.includes("convocatoria") ||
    c === "responder_asistencia" ||
    c === "invitar_externos" ||
    c === "dividir_bandos" ||
    c === "dividir_equipos"
  ) {
    return PermissionModuleId.CONVOCATORIAS;
  }
  if (c.includes("grupo")) return PermissionModuleId.GRUPOS;
  if (c.includes("deporte") || c.includes("posicion")) return PermissionModuleId.DEPORTES;
  if (c.includes("usuario") || c === "suspender_jugadores") return PermissionModuleId.USUARIOS;
  if (c.includes("rol") || c.includes("permiso")) return PermissionModuleId.ROLES;
  return PermissionModuleId.OTROS;
}

export function getPermissionModule(clave: string): PermissionModuleMeta {
  return PERMISSION_MODULES[getPermissionModuleId(clave)];
}

/** Icono según nombre de deporte (listas, filas, tabs). */
export function getDeporteIcon(deporteNombre?: string | null): LucideIcon {
  // Sin tildes: «Vóleibol» y «voleibol» son lo mismo.
  const name = (deporteNombre ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const incluye = (...palabras: string[]) => palabras.some((p) => name.includes(p));
  if (incluye("futbol", "soccer", "futsal")) return Goal;
  if (incluye("basquet", "basket", "baloncesto")) return ShoppingBasket;
  if (incluye("tenis", "tennis", "padel")) return SportShoe;
  if (incluye("voley", "volei", "volley")) return Volleyball;
  if (incluye("ciclismo", "bici")) return Bike;
  if (incluye("running", "correr", "trotar", "atletismo")) return Footprints;
  return Trophy;
}

/** Navegación: barra lateral, riel de tableta, barra inferior y menú. */
export interface NavItemConfig {
  path: string;
  label: string;
  icon: LucideIcon;
  permission?: string;
  anyPermissions?: string[];
}

/** Lo que usa cualquier persona. */
export const NAV_GENERAL: NavItemConfig[] = [
  { path: "/dashboard", label: "Inicio", icon: House },
  { path: "/convocatorias", label: "Partidos", icon: CalendarDays },
  { path: "/mis-asistencias", label: "Mis asistencias", icon: ClipboardCheck },
  { path: "/mis-grupos", label: "Grupos", icon: UsersRound, permission: "ver_grupos" },
];

/** Para quien organiza. */
export const NAV_CONFIG: NavItemConfig[] = [
  { path: "/deportes", label: "Deportes y posiciones", icon: Medal, permission: "gestionar_deportes" },
];

export const NAV_ADMIN: NavItemConfig[] = [
  { path: "/usuarios", label: "Usuarios", icon: UserCog, permission: "ver_usuarios" },
  { path: "/roles", label: "Roles", icon: ShieldCheck, permission: "ver_roles" },
  { path: "/permisos", label: "Permisos", icon: KeyRound, anyPermissions: ["ver_permisos", "gestionar_roles"] },
];

export function isNavItemActive(item: Pick<NavItemConfig, "path">, pathname: string): boolean {
  if (item.path === "/convocatorias") return pathname.startsWith("/convocatorias") || pathname.startsWith("/votaciones");
  return pathname === item.path || pathname.startsWith(`${item.path}/`);
}

export function filterNavItems(items: NavItemConfig[], hasPermission: (p: string) => boolean): NavItemConfig[] {
  return items.filter((item) => {
    if (item.permission && !hasPermission(item.permission)) return false;
    if (item.anyPermissions?.length && !item.anyPermissions.some(hasPermission)) return false;
    return true;
  });
}

export interface RouteMeta {
  /** Título de la pestaña del navegador. */
  title: string;
  /** Pantalla de la que cuelga: muestra «volver» en la cabecera. */
  parent?: { label: string; path: string };
}

const PARTIDOS = { label: "Partidos", path: "/convocatorias" };

/** Título y pantalla superior de cada ruta. El orden importa: gana la primera que coincide. */
const ROUTES: [RegExp, RouteMeta][] = [
  [/^\/dashboard/, { title: "Inicio" }],
  [/^\/convocatorias\/recurrentes\/\d+\/edit/, { title: "Editar partido fijo", parent: { label: "Partidos", path: "/convocatorias?vista=fijos" } }],
  [/^\/convocatorias\/(rapido|new|recurrentes\/new)/, { title: "Crear partido", parent: PARTIDOS }],
  [/^\/convocatorias\/\d+\/edit/, { title: "Editar partido" }],
  [/^\/convocatorias\/\d+/, { title: "Partido", parent: PARTIDOS }],
  [/^\/convocatorias/, { title: "Partidos" }],
  [/^\/votaciones/, { title: "Votación de horario", parent: { label: "Inicio", path: "/dashboard" } }],
  [/^\/mis-asistencias/, { title: "Mis asistencias" }],
  [/^\/mis-grupos\/\d+\/cuentas/, { title: "Cuentas del grupo" }],
  [/^\/mis-grupos/, { title: "Grupos" }],
  [/^\/perfil/, { title: "Mi perfil" }],
  [/^\/deportes/, { title: "Deportes y posiciones" }],
  [/^\/usuarios/, { title: "Usuarios" }],
  [/^\/roles/, { title: "Roles" }],
  [/^\/permisos/, { title: "Permisos" }],
];

export function getRouteMeta(pathname: string): RouteMeta | undefined {
  const meta = ROUTES.find(([re]) => re.test(pathname))?.[1];
  const cuentas = pathname.match(/^\/mis-grupos\/(\d+)\/cuentas(\/\d+)?/);
  if (meta && cuentas) {
    const parent = cuentas[2]
      ? { label: "Cuentas del grupo", path: `/mis-grupos/${cuentas[1]}/cuentas` }
      : { label: "Grupos", path: `/mis-grupos?grupo=${cuentas[1]}` };
    return { ...meta, parent };
  }
  const edit = pathname.match(/^(\/convocatorias\/\d+)\/edit/);
  return meta && edit ? { ...meta, parent: { label: "Volver al partido", path: edit[1] } } : meta;
}
