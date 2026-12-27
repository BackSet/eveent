import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/services/api";
import { getApiErrorMessage } from "@/lib/constants";
import type { AutoAceptacionConfig, AutoAceptacionModo } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { PresetChips } from "@/components/ui/preset-chips";
import { EventDateTimePicker } from "@/components/convocatoria/EventDateTimePicker";
import { ProfileSectionCard } from "@/components/perfil/ProfileSectionCard";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/hooks/useAuth";
import { logError } from "@/lib/utils";

type ModoUi = AutoAceptacionModo | "OFF";

const MODO_LABELS: Record<ModoUi, string> = {
  OFF: "No",
  HOY: "Hoy",
  DIA: "Un día",
  DESDE_FECHA_HORA: "Desde una fecha",
};

const MODO_HINTS: Record<ModoUi, string> = {
  OFF: "Tú respondes cada invitación.",
  HOY: "Decimos que vas a los partidos de hoy a los que te inviten.",
  DIA: "Decimos que vas a los partidos de ese día.",
  DESDE_FECHA_HORA: "Decimos que vas a todos los partidos desde ese momento.",
};

function toDateTimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toDateLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toApiDateTime(local: string): string | undefined {
  if (!local?.trim()) return undefined;
  if (local.length === 10) return `${local}T00:00:00`;
  return local.length === 16 ? `${local}:00` : local;
}

/** Responder «Voy» automáticamente a las invitaciones que caen en los días elegidos. */
export function AutoAceptacionCard() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const loadErrorToastShownRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<AutoAceptacionConfig | null>(null);
  const [modoUi, setModoUi] = useState<ModoUi>("OFF");
  const [diaLocal, setDiaLocal] = useState("");
  const [desdeLocal, setDesdeLocal] = useState("");

  const isSuspended =
    user?.fechaFinSuspension && new Date(user.fechaFinSuspension) > new Date();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<AutoAceptacionConfig>("/api/usuarios/me/auto-aceptacion");
      setConfig(data);
      const modo = (data.modo as ModoUi) || "OFF";
      setModoUi(modo === "OFF" ? "OFF" : modo);
      setDiaLocal(toDateLocal(data.referencia));
      setDesdeLocal(toDateTimeLocal(data.referencia));
    } catch (err) {
      logError("Error", err);
      if (!loadErrorToastShownRef.current) {
        loadErrorToastShownRef.current = true;
        toastRef.current.error(
          getApiErrorMessage(err) || "No pudimos cargar tus respuestas automáticas"
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (aplicarPendientes: boolean) => {
    setSaving(true);
    try {
      let referencia: string | undefined;
      if (modoUi === "DIA") {
        referencia = toApiDateTime(diaLocal);
        if (!referencia) {
          toast.error("Elige el día.");
          setSaving(false);
          return;
        }
      } else if (modoUi === "DESDE_FECHA_HORA") {
        referencia = toApiDateTime(desdeLocal);
        if (!referencia) {
          toast.error("Elige desde cuándo.");
          setSaving(false);
          return;
        }
      }

      const { data } = await api.put<AutoAceptacionConfig>("/api/usuarios/me/auto-aceptacion", {
        modo: modoUi,
        referencia: referencia ?? null,
        aplicarPendientes: aplicarPendientes,
      });
      setConfig(data);
      updateUser({
        autoAceptacionActiva: data.activa,
        autoAceptacionResumen: data.resumen,
        autoAceptacionModo: data.modo,
      });
      if (aplicarPendientes && (data.pendientesAplicados ?? 0) > 0) {
        toast.success(
          "Respondimos por ti",
          data.pendientesAplicados === 1 ? "Vas a 1 partido más." : `Vas a ${data.pendientesAplicados} partidos más.`
        );
      } else {
        toast.success("Guardado", MODO_HINTS[modoUi]);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err) || "No se guardó. Inténtalo otra vez.");
    } finally {
      setSaving(false);
    }
  };

  const pendientes = modoUi === "OFF" ? 0 : (config?.pendientesAplicables ?? 0);

  return (
    <ProfileSectionCard title="Responder por mí">
      {isSuspended && <p className="callout tone-warning">Mientras dure tu suspensión, no respondemos por ti.</p>}
      {loading ? (
        <Spinner size="sm" />
      ) : (
        <>
          <p className="text-sm">¿Respondemos «Voy» por ti cuando te inviten a un partido?</p>
          <PresetChips
            label="Cuándo responder por mí"
            activeId={modoUi}
            options={(["OFF", "HOY", "DIA", "DESDE_FECHA_HORA"] as const).map((id) => ({
              id,
              label: MODO_LABELS[id],
              onClick: () => setModoUi(id),
            }))}
          />
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {MODO_HINTS[modoUi]}
          </p>
          {modoUi === "DIA" && (
            <Input type="date" aria-label="Día" value={diaLocal} onChange={(e) => setDiaLocal(e.target.value)} className="max-w-xs" />
          )}
          {modoUi === "DESDE_FECHA_HORA" && <EventDateTimePicker value={desdeLocal} onChange={setDesdeLocal} />}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => save(false)}>
              {saving && <Spinner size="sm" />} Guardar
            </Button>
            {pendientes > 0 && (
              <Button type="button" variant="ghost" disabled={saving} onClick={() => save(true)}>
                {pendientes === 1 ? "Guardar y responder 1 pendiente" : `Guardar y responder ${pendientes} pendientes`}
              </Button>
            )}
          </div>
        </>
      )}
    </ProfileSectionCard>
  );
}
