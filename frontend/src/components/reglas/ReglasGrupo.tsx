import { useEffect, useState } from "react";
import { ListChecks } from "lucide-react";
import api from "@/services/api";
import type { Grupo, Regla } from "@/types";
import { ReglasDialog } from "@/components/reglas/ReglasDialog";
import { ReglasLista } from "@/components/reglas/ReglasLista";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** Reglas que se aplican solas a todos los partidos del grupo. */
export function ReglasGrupo({ grupo }: { grupo: Grupo }) {
  const toast = useToast();
  const [reglas, setReglas] = useState<Regla[] | null>(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    let cancelado = false;
    setReglas(null);
    api.get<Regla[]>(`/api/grupos/${grupo.id}/reglas`).then(({ data }) => !cancelado && setReglas(data)).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [grupo.id]);

  if (!reglas || (reglas.length === 0 && !grupo.puedeGestionar)) return null;

  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">Reglas del grupo</h3>
          {reglas.length === 0 && <p className="text-sm text-muted-foreground">Ponlas una vez y valen para todos sus partidos.</p>}
        </div>
        {grupo.puedeGestionar && (
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => setAbierto(true)}>
            <ListChecks aria-hidden /> {reglas.length > 0 ? "Editar" : "Poner reglas"}
          </Button>
        )}
      </div>
      {reglas.length > 0 && <ReglasLista reglas={reglas} className="mt-1" />}
      <ReglasDialog
        open={abierto}
        onOpenChange={setAbierto}
        title="Reglas del grupo"
        description={`Se aplican a todos los partidos de ${grupo.nombre}.`}
        reglas={reglas}
        onGuardar={async (nuevas) => {
          const { data } = await api.put<Regla[]>(`/api/grupos/${grupo.id}/reglas`, { reglas: nuevas });
          setReglas(data);
          toast.success("Reglas guardadas", grupo.nombre);
        }}
      />
    </div>
  );
}
