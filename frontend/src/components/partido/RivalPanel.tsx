import { useEffect, useState } from "react";
import { Check, Link2, X } from "lucide-react";
import api from "@/services/api";
import type { Convocatoria, Opcion, Reto } from "@/types";
import { BuscadorRival } from "@/components/crear/BuscadorRival";
import { ElegirGrupo } from "@/components/partido/ElegirGrupo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";

interface RivalPanelProps {
  conv: Convocatoria;
  /** Cambia cuando cambia quién va. */
  version: string;
  onCambio: () => void;
  /** Abre el enlace del partido, si se puede invitar. */
  onEnlace?: () => void;
}

/** El rival de un partido entre grupos: aceptarlo, elegirlo o cambiarlo. No muestra nada a quien no decide. */
export function RivalPanel({ conv, version, onCambio, onEnlace }: RivalPanelProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [reto, setReto] = useState<Reto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [elegido, setElegido] = useState<number | null>(null);

  useEffect(() => {
    let cancelado = false;
    api.get<Reto>(`/api/convocatorias/${conv.id}/reto`).then(({ data }) => !cancelado && setReto(data)).catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [conv.id, version]);

  if (!reto) return null;
  const base = `/api/convocatorias/${conv.id}/reto`;
  const anfitrion = conv.gruposEquipo?.[0]?.grupoNombre ?? "El otro grupo";
  const conQuien = reto.puedoAceptarCon.find((g) => g.id === elegido) ?? reto.puedoAceptarCon[0];

  async function hacer(accion: () => Promise<unknown>, exito: string) {
    setOcupado(true);
    try {
      await accion();
      toast.success(exito);
    } catch (err) {
      toast.error("No se pudo guardar", getApiErrorMessage(err));
    } finally {
      setOcupado(false);
      onCambio();
    }
  }

  async function retirar(g: Opcion) {
    const ok = await confirm({
      title: reto!.puedeElegirRival ? `Quitar a ${g.nombre}` : `${g.nombre} no puede jugar`,
      description: "Su gente deja el partido y vuelve a faltar rival. Se avisa a quienes van.",
      confirmLabel: reto!.puedeElegirRival ? "Quitar" : "Avisar que no pueden",
      variant: "danger",
    });
    if (ok) await hacer(() => api.delete(`${base}/${g.id}`), `${g.nombre} ya no juega este partido`);
  }

  if (conQuien) {
    return (
      <section aria-labelledby="reto" className="space-y-3 rounded-lg border border-primary-text bg-card p-4">
        <h2 id="reto" className="break-words font-semibold">
          {reto.invitado ? `${anfitrion} quiere jugar contra ${conQuien.nombre}` : `${anfitrion} busca rival`}
        </h2>
        <ElegirGrupo grupos={reto.puedoAceptarCon} valor={conQuien.id} onChange={setElegido} />
        <div className="flex flex-wrap gap-2">
          <Button
            // El naranja es para «Voy», si también puede contestar.
            variant={conv.puedeInscribirse === false ? "default" : "outline"}
            disabled={ocupado}
            onClick={() => hacer(() => api.post(`${base}/${conQuien.id}/aceptar`), `${conQuien.nombre} juega este partido`)}
          >
            {ocupado ? <Spinner /> : <Check aria-hidden />} {reto.invitado ? "Aceptar" : `Jugar con ${conQuien.nombre}`}
          </Button>
          {reto.invitado && (
            <Button variant="outline" disabled={ocupado} onClick={() => hacer(() => api.delete(`${base}/${conQuien.id}`), "Avisamos que no pueden")}>
              <X aria-hidden /> No podemos
            </Button>
          )}
        </div>
      </section>
    );
  }

  if (reto.puedeElegirRival && reto.faltaRival) {
    const [espera] = reto.esperando;
    return (
      <section aria-labelledby="rival" className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 id="rival" className="break-words font-semibold">
          {espera ? `Falta que ${espera.nombre} acepte` : "Falta rival"}
        </h2>
        {espera ? (
          <Button variant="outline" size="sm" disabled={ocupado} onClick={() => hacer(() => api.delete(`${base}/${espera.id}`), "Elige otro rival")}>
            Elegir otro
          </Button>
        ) : (
          <>
            {reto.rechazaron.length > 0 && (
              <p className="text-sm text-muted-foreground">No pueden: {reto.rechazaron.map((g) => g.nombre).join(", ")}.</p>
            )}
            <BuscadorRival
              excluir={(conv.gruposEquipo ?? []).map((g) => g.grupoId)}
              onElegir={(g) => hacer(() => api.post(`${base}/${g.id}`), `Le pedimos a ${g.nombre} que acepte`)}
            />
            {onEnlace && (
              <Button variant="outline" onClick={onEnlace}>
                <Link2 aria-hidden /> Mandar enlace al rival
              </Button>
            )}
          </>
        )}
      </section>
    );
  }

  if (reto.puedoRetirar.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {reto.puedoRetirar.map((g) => (
        <Button key={g.id} variant="ghost" size="sm" className="-ml-3.5 max-w-full text-muted-foreground" disabled={ocupado} onClick={() => retirar(g)}>
          <X aria-hidden /> <span className="truncate">{reto.puedeElegirRival ? `Quitar a ${g.nombre}` : `${g.nombre} ya no puede`}</span>
        </Button>
      ))}
    </div>
  );
}
