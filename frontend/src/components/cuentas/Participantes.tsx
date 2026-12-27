import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import api from "@/services/api";
import type { Cobro, GrupoMiembro } from "@/types";
import { Pregunta } from "@/components/crear/campos";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { getApiErrorMessage } from "@/lib/constants";
import { personas } from "@/lib/dinero";

interface Invitado {
  aporteId?: number;
  nombre: string;
}

interface UseParticipantesOptions {
  open: boolean;
  /** Sin grupo no se carga a nadie. */
  grupoId?: number;
  cobro?: Cobro | null;
  /** Quien no paga: a quien se celebra. */
  excluirId?: number | null;
}

/** Quiénes pagan algo que no es un partido. Al empezar, todo el grupo. */
export function useParticipantes({ open, grupoId, cobro, excluirId }: UseParticipantesOptions) {
  const [miembros, setMiembros] = useState<GrupoMiembro[]>([]);
  const [marcados, setMarcados] = useState<number[]>([]);
  const [invitados, setInvitados] = useState<Invitado[]>([]);
  const [nuevoInvitado, setNuevoInvitado] = useState("");
  const [verLista, setVerLista] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const yaEstan = cobro?.personas ?? [];
    setInvitados(yaEstan.filter((p) => !p.usuarioId).map((p) => ({ aporteId: p.aporteId!, nombre: p.nombre })));
    setNuevoInvitado("");
    setVerLista(false);
    setError("");
    setListo(false);
    if (!grupoId) return;

    let cancelado = false;
    api
      .get<GrupoMiembro[]>(`/api/grupos/${grupoId}/jugadores`)
      .then(({ data }) => {
        if (cancelado) return;
        // Quien dejó el grupo pero sigue en el evento también tiene que verse.
        const fuera = yaEstan
          .filter((p) => p.usuarioId && !data.some((m) => m.id === p.usuarioId))
          .map((p) => ({ id: p.usuarioId!, nombre: p.nombre, username: p.username ?? undefined, email: "" }));
        setMiembros([...data, ...fuera]);
        setMarcados(yaEstan.length > 0 ? yaEstan.flatMap((p) => p.usuarioId ?? []) : data.map((m) => m.id));
        setListo(true);
      })
      .catch((err) => !cancelado && setError(getApiErrorMessage(err)));
    return () => {
      cancelado = true;
    };
    // Solo al abrir o cambiar de grupo: una recarga de fondo no debe pisar lo que se está escribiendo.
  }, [open, grupoId]);

  const posibles = miembros.filter((m) => m.id !== excluirId);
  const elegidos = marcados.filter((id) => posibles.some((m) => m.id === id));
  const pendiente = nuevoInvitado.trim();
  const listaInvitados = pendiente ? [...invitados, { nombre: pendiente }] : invitados;

  return {
    listo,
    error,
    miembros,
    posibles,
    elegidos,
    setMarcados,
    invitados,
    setInvitados,
    listaInvitados,
    nuevoInvitado,
    setNuevoInvitado,
    verLista,
    setVerLista,
    total: elegidos.length + listaInvitados.length,
    datos: { usuarioIds: elegidos, invitados: listaInvitados },
  };
}

/** Resume quiénes participan y deja cambiar la lista. */
export function Participantes({ p, todos = "todo el grupo" }: { p: ReturnType<typeof useParticipantes>; todos?: string }) {
  const { posibles, elegidos, setMarcados, invitados, setInvitados, listaInvitados, nuevoInvitado, setNuevoInvitado, total } = p;
  const completo = elegidos.length === posibles.length;

  if (!p.listo) return null;
  if (!p.verLista) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p>
          <span className="font-semibold">Participan</span> {completo && listaInvitados.length === 0 ? `${todos} (${total})` : personas(total)}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => p.setVerLista(true)}>
          Cambiar
        </Button>
      </div>
    );
  }

  function anadirInvitado() {
    if (!nuevoInvitado.trim()) return;
    setInvitados(listaInvitados);
    setNuevoInvitado("");
  }

  return (
    <Pregunta titulo={`¿Quiénes participan?${total > 0 ? ` (${total})` : ""}`}>
      {posibles.length > 0 && (
        <>
          <ul aria-label="Personas del grupo" className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {posibles.map((m) => (
              <li key={m.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-accent">
                  <Checkbox
                    checked={elegidos.includes(m.id)}
                    onCheckedChange={(v) => setMarcados(v === true ? [...elegidos, m.id] : elegidos.filter((id) => id !== m.id))}
                  />
                  <PlayerIdentity nombre={m.nombre} username={m.username} variant="list" className="min-w-0 flex-1" />
                </label>
              </li>
            ))}
          </ul>
          <Button type="button" variant="ghost" size="sm" onClick={() => setMarcados(completo ? [] : posibles.map((m) => m.id))}>
            {completo ? "Quitar a todos" : "Elegir a todos"}
          </Button>
        </>
      )}
      {invitados.length > 0 && (
        <ul aria-label="Invitados" className="divide-y divide-border rounded-md border border-border">
          {invitados.map((i, indice) => (
            <li key={i.aporteId ?? `nuevo-${indice}`} className="flex items-center gap-3 py-1 pl-3 pr-1">
              <PlayerIdentity nombreExterno={i.nombre} variant="list" className="min-w-0 flex-1" />
              <Button type="button" variant="ghost" size="icon" aria-label={`Quitar a ${i.nombre}`} onClick={() => setInvitados(invitados.filter((x) => x !== i))}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          aria-label="Añadir a alguien sin cuenta"
          maxLength={120}
          placeholder="Alguien que no está en el grupo"
          value={nuevoInvitado}
          onChange={(e) => setNuevoInvitado(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            anadirInvitado();
          }}
        />
        <Button type="button" variant="outline" size="icon" aria-label="Añadir" disabled={!nuevoInvitado.trim()} onClick={anadirInvitado}>
          <Plus aria-hidden />
        </Button>
      </div>
    </Pregunta>
  );
}
