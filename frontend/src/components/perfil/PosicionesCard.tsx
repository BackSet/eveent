import { useEffect, useRef, useState } from "react";
import api from "@/services/api";
import type { Deporte, PosicionesDeporte, UsuarioPosicionDto } from "@/types";
import { getApiErrorMessage } from "@/lib/constants";
import { logError } from "@/lib/utils";
import { ProfileSectionCard } from "@/components/perfil/ProfileSectionCard";
import { PosicionesSelector } from "@/components/partido/PosicionesSelector";
import { Button } from "@/components/ui/button";
import { InlineListSkeleton } from "@/components/ui/page-skeletons";
import { PresetChips } from "@/components/ui/preset-chips";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";

/** De qué juegas en cada deporte, por orden de preferencia. */
export function PosicionesCard() {
  const toast = useToast();
  const [deportes, setDeportes] = useState<Deporte[]>([]);
  const [deporteId, setDeporteId] = useState<number | null>(null);
  const [posiciones, setPosiciones] = useState<PosicionesDeporte[] | null>(null);
  const [mias, setMias] = useState<UsuarioPosicionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const guardadas = useRef("");

  useEffect(() => {
    Promise.all([api.get<Deporte[]>("/api/deportes"), api.get<UsuarioPosicionDto[]>("/api/usuarios/me/posiciones")])
      .then(([d, p]) => {
        setDeportes(d.data);
        setMias(p.data);
        guardadas.current = JSON.stringify(p.data);
        // Se abre por el deporte que ya usa.
        setDeporteId(p.data[0]?.deporteId ?? d.data[0]?.id ?? null);
      })
      .catch((err) => logError("Error al cargar posiciones", err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (deporteId === null) return;
    let cancelado = false;
    setPosiciones(null);
    api
      .get<PosicionesDeporte[]>(`/api/deportes/${deporteId}/posiciones`)
      .then(({ data }) => !cancelado && setPosiciones(data))
      .catch((err) => {
        logError("Error al cargar posiciones", err);
        if (!cancelado) setPosiciones([]);
      });
    return () => {
      cancelado = true;
    };
  }, [deporteId]);

  const deporte = deportes.find((d) => d.id === deporteId);
  const elegidas = mias.filter((p) => p.deporteId === deporteId).sort((a, b) => a.prioridad - b.prioridad);
  const cambios = !loading && JSON.stringify(mias) !== guardadas.current;

  function elegir(ids: number[]) {
    if (!deporte) return;
    const nuevas = ids.map((id, i) => ({
      posicionId: id,
      posicionNombre:
        posiciones?.find((p) => p.id === id)?.nombre ?? elegidas.find((p) => p.posicionId === id)?.posicionNombre ?? "",
      deporteId: deporte.id,
      deporteNombre: deporte.nombre,
      prioridad: i + 1,
    }));
    setMias((prev) => [...prev.filter((p) => p.deporteId !== deporte.id), ...nuevas]);
  }

  async function guardar() {
    setGuardando(true);
    try {
      const { data } = await api.put<UsuarioPosicionDto[]>("/api/usuarios/me/posiciones", mias);
      setMias(data);
      guardadas.current = JSON.stringify(data);
      toast.success("Posiciones guardadas");
    } catch (err) {
      toast.error("No se guardaron tus posiciones", getApiErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <ProfileSectionCard
      title="De qué juegas"
      description="Toca tus posiciones, empezando por la favorita. Así los equipos salen parejos."
    >
      {loading ? (
        <InlineListSkeleton rows={3} />
      ) : (
        <>
          <PresetChips
            label="Deporte"
            activeId={String(deporteId)}
            options={deportes.map((d) => {
              const n = mias.filter((p) => p.deporteId === d.id).length;
              return { id: String(d.id), label: n > 0 ? `${d.nombre} (${n})` : d.nombre, onClick: () => setDeporteId(d.id) };
            })}
          />
          <div className="border-t border-border pt-4">
            {posiciones === null ? (
              <Spinner size="sm" />
            ) : posiciones.length === 0 ? (
              <p className="text-sm text-muted-foreground">Este deporte no tiene posiciones.</p>
            ) : (
              <PosicionesSelector posiciones={posiciones} elegidas={elegidas.map((p) => p.posicionId)} onChange={elegir} />
            )}
          </div>
          <Button variant="outline" onClick={guardar} disabled={!cambios || guardando}>
            {guardando && <Spinner size="sm" />} Guardar posiciones
          </Button>
        </>
      )}
    </ProfileSectionCard>
  );
}
