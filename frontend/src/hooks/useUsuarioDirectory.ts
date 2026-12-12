import { useCallback, useEffect, useMemo, useState } from "react";
import api from "@/services/api";
import { useAuth } from "@/hooks/useAuth";
import { useDebounce } from "@/hooks/useDebounce";
import { hasAnyPermission } from "@/lib/permissions";
import type { Usuario } from "@/types";

/** Datos mínimos que devuelve el buscador público de usuarios. */
interface UsuarioBusqueda {
  id: number;
  nombre: string;
  username?: string;
  numeroCamiseta?: number;
}

export const MIN_BUSQUEDA_USUARIOS = 2;

type UsuarioConocido = Pick<Usuario, "id" | "nombre"> & Partial<Usuario>;

/**
 * Directorio de usuarios para elegir jugadores (grupos, invitaciones).
 *
 * - Con permisos de administración de usuarios carga el listado completo, como antes.
 * - Cualquier otro organizador usa el buscador ligero (`/api/usuarios/buscar`), que solo
 *   devuelve nombre y usuario: hay que escribir al menos {@link MIN_BUSQUEDA_USUARIOS} letras.
 *
 * Los usuarios ya vistos (resultados previos, miembros de grupos) se recuerdan para que las
 * selecciones sigan mostrándose aunque cambie la búsqueda.
 */
export function useUsuarioDirectory(query: string) {
  const { hasPermission } = useAuth();
  const canListAll = hasAnyPermission(
    hasPermission,
    "ver_usuarios",
    "crear_usuarios",
    "editar_usuarios",
    "dar_baja_usuarios"
  );

  const [conocidos, setConocidos] = useState<Map<number, Usuario>>(new Map());
  const [resultIds, setResultIds] = useState<number[]>([]);
  const [searching, setSearching] = useState(false);
  const debouncedQuery = useDebounce(query.trim(), 300);

  const remember = useCallback((users: UsuarioConocido[]) => {
    if (users.length === 0) return;
    setConocidos((prev) => {
      const next = new Map(prev);
      for (const u of users) {
        const previo = next.get(u.id);
        next.set(u.id, { ...previo, ...u, email: u.email ?? previo?.email ?? "" } as Usuario);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!canListAll) return;
    let cancelled = false;
    api
      .get<Usuario[]>("/api/usuarios")
      .then((res) => {
        if (!cancelled) remember(res.data);
      })
      .catch(() => {
        /* Sin listado: el buscador sigue disponible. */
      });
    return () => {
      cancelled = true;
    };
  }, [canListAll, remember]);

  useEffect(() => {
    if (canListAll) return;
    if (debouncedQuery.length < MIN_BUSQUEDA_USUARIOS) {
      setResultIds([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    api
      .get<UsuarioBusqueda[]>(`/api/usuarios/buscar?q=${encodeURIComponent(debouncedQuery)}`)
      .then((res) => {
        if (cancelled) return;
        remember(res.data);
        setResultIds(res.data.map((u) => u.id));
      })
      .catch(() => {
        if (!cancelled) setResultIds([]);
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canListAll, debouncedQuery, remember]);

  /** Usuarios que coinciden con la búsqueda actual. */
  const resultados = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (canListAll) {
      const todos = [...conocidos.values()];
      if (!q) return todos;
      return todos.filter(
        (u) =>
          u.nombre.toLowerCase().includes(q) ||
          (u.username ?? "").toLowerCase().includes(q) ||
          (u.email ?? "").toLowerCase().includes(q)
      );
    }
    if (q.length < MIN_BUSQUEDA_USUARIOS) return [];
    return resultIds.map((id) => conocidos.get(id)).filter((u): u is Usuario => u !== undefined);
  }, [canListAll, conocidos, query, resultIds]);

  const getUsuario = useCallback((id: number) => conocidos.get(id), [conocidos]);

  return {
    /** true si se cargó el listado completo; false si se usa el buscador. */
    canListAll,
    resultados,
    searching,
    getUsuario,
    remember,
    /** Falta escribir más para buscar (solo en modo buscador). */
    needsMoreChars: !canListAll && query.trim().length < MIN_BUSQUEDA_USUARIOS,
  };
}
