import { useState } from "react";
import { Check, CheckCheck, ListChecks, Megaphone, MessageCircle } from "lucide-react";
import api from "@/services/api";
import type { Aviso, Convocatoria, InformacionPartido } from "@/types";
import { AvisoDialog } from "@/components/reglas/AvisoDialog";
import { AvisosLista } from "@/components/reglas/AvisosLista";
import { ReglasDialog } from "@/components/reglas/ReglasDialog";
import { ReglasLista } from "@/components/reglas/ReglasLista";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/constants";
import { formatDateTime } from "@/lib/formatDate";
import { whatsappShareUrl } from "@/lib/invite";
import { resumenTexto } from "@/lib/reglas";

interface AntesDeIrProps {
  conv: Convocatoria;
  info: InformacionPartido;
  /** Quien consulta va al partido o está en espera. */
  voy: boolean;
  onCambio: (info: InformacionPartido) => void;
}

/** Avisos y reglas del partido, con la confirmación de lectura y, para quien organiza, quién falta. */
export function AntesDeIr({ conv, info, voy, onCambio }: AntesDeIrProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [avisoAbierto, setAvisoAbierto] = useState(false);
  const [reglasAbierto, setReglasAbierto] = useState(false);
  const [marcando, setMarcando] = useState(false);

  const vacio = info.reglas.length === 0 && info.avisos.length === 0;
  if (vacio && !info.puedeAvisar && !info.puedeEditarReglas) return null;

  const faltan = info.faltan ?? [];
  const sinCuenta = info.sinCuenta ?? [];
  const enterados = info.enterados ?? 0;
  const conCuenta = enterados + faltan.length;

  async function enterado() {
    setMarcando(true);
    try {
      const { data } = await api.post<InformacionPartido>(`/api/convocatorias/${conv.id}/enterado`, { hasta: info.ultimoCambio });
      onCambio(data);
    } catch (err) {
      toast.error("No se guardó", getApiErrorMessage(err));
    } finally {
      setMarcando(false);
    }
  }

  async function eliminar(aviso: Aviso) {
    const ok = await confirm({
      title: "Eliminar el aviso",
      description: "Nadie más podrá verlo.",
      confirmLabel: "Eliminar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const { data } = await api.delete<InformacionPartido>(`/api/convocatorias/${conv.id}/avisos/${aviso.id}`);
      onCambio(data);
      toast.success("Aviso eliminado");
    } catch (err) {
      toast.error("No se pudo eliminar", getApiErrorMessage(err));
    }
  }

  const textoCompartir = [`${conv.titulo}. ${formatDateTime(conv.fechaHora ?? null)}`, resumenTexto(info, conv.fechaHora)].join("\n\n");

  return (
    <section aria-labelledby="antes-de-ir" className="space-y-3">
      <h2 id="antes-de-ir" className="titulo-seccion">
        Antes de ir
      </h2>

      {vacio && <p className="text-muted-foreground">Di a qué hora llegar, qué traer o qué pide el dueño de la cancha.</p>}

      {info.avisos.length > 0 && <AvisosLista avisos={info.avisos} onEliminar={info.puedeGestionar ? eliminar : undefined} />}

      {info.reglas.length > 0 && (
        <div className="rounded-lg border border-border bg-card px-4">
          <ReglasLista reglas={info.reglas} fechaHora={conv.fechaHora} conOrigen />
        </div>
      )}

      {voy && !vacio && info.pendiente && (
        <Button variant="outline" onClick={enterado} disabled={marcando} className="w-full sm:w-auto">
          {marcando ? <Spinner /> : <Check aria-hidden />} Entendido
        </Button>
      )}
      {voy && !vacio && !info.pendiente && !info.puedeGestionar && (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CheckCheck size={16} aria-hidden /> Ya lo leíste.
        </p>
      )}

      {info.puedeGestionar && !vacio && conCuenta + sinCuenta.length > 0 && (
        <div className="space-y-1 text-sm">
          {conCuenta > 0 && (
            <p>
              <strong>
                {faltan.length === 0 ? "Todos lo han leído." : `${enterados} de ${conCuenta} lo han leído.`}
              </strong>{" "}
              {faltan.length > 0 && <span className="text-muted-foreground">Faltan: {faltan.join(", ")}.</span>}
            </p>
          )}
          {sinCuenta.length > 0 && (
            <p className="text-muted-foreground">
              Sin cuenta, avísales tú: {sinCuenta.join(", ")}.
            </p>
          )}
        </div>
      )}

      {(info.puedeAvisar || info.puedeEditarReglas) && (
        <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1 max-sm:[&>*]:px-3">
          {info.puedeAvisar && (
            <Button variant="outline" onClick={() => setAvisoAbierto(true)}>
              <Megaphone aria-hidden /> Dar un aviso
            </Button>
          )}
          {info.puedeEditarReglas && (
            <Button variant="outline" onClick={() => setReglasAbierto(true)}>
              <ListChecks aria-hidden /> {info.reglas.length > 0 ? "Editar reglas" : "Poner reglas"}
            </Button>
          )}
          {!vacio && info.puedeAvisar && (
            <Button asChild variant="outline">
              <a href={whatsappShareUrl(textoCompartir)} target="_blank" rel="noopener noreferrer">
                <MessageCircle aria-hidden /> Enviar por WhatsApp
              </a>
            </Button>
          )}
        </div>
      )}

      <AvisoDialog open={avisoAbierto} onOpenChange={setAvisoAbierto} convocatoriaId={conv.id} onPublicado={onCambio} />
      <ReglasDialog
        open={reglasAbierto}
        onOpenChange={setReglasAbierto}
        title="Reglas del partido"
        reglas={info.reglas.filter((r) => r.origen === "PARTIDO")}
        deporteNombre={conv.deporteNombre}
        grupoId={conv.grupoId}
        onGuardar={async (reglas) => {
          const { data } = await api.put<InformacionPartido>(`/api/convocatorias/${conv.id}/reglas`, { reglas });
          onCambio(data);
          toast.success("Reglas guardadas");
        }}
      />
    </section>
  );
}
