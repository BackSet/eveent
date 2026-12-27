import { useState, useEffect, useMemo } from "react";
import { useLocation, useParams, useNavigate } from "react-router-dom";
import api from "@/services/api";
import { getApiErrorMessage, parseRrule, RRULE_DAYS } from "@/lib/constants";
import { RRuleBuilder } from "@/components/RRuleBuilder";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { FormPageSkeleton } from "@/components/ui/page-skeletons";
import { Send } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import type { ConfiguracionRecurrente, Convocatoria, Deporte, Grupo, HorarioDia, InformacionPartido, ReglaEditable } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/components/ui/toast";
import { EventDateTimePicker } from "@/components/convocatoria/EventDateTimePicker";
import { InscripcionDeadlinePicker } from "@/components/convocatoria/InscripcionDeadlinePicker";
import { CierreFijoPicker } from "@/components/convocatoria/CierreFijoPicker";
import { DuracionPicker } from "@/components/convocatoria/DuracionPicker";
import { ResumenFijo } from "@/components/convocatoria/ResumenFijo";
import { FieldError } from "@/components/ui/field-error";
import {
  BarraEnviar,
  CampoDeporte,
  CampoLugar,
  CampoPlazas,
  CampoTexto,
  Pregunta,
} from "@/components/crear/campos";
import { ModosCrear } from "@/components/crear/ModosCrear";
import { CampoQuienJuega } from "@/components/crear/QuienJuega";
import { ReglasEditor } from "@/components/reglas/ReglasEditor";
import { aEditable, reglasParaGuardar } from "@/lib/reglas";
import { PresetChips } from "@/components/ui/preset-chips";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useFormDirty } from "@/hooks/useFormDirty";
import { validateInscripcionDeadline } from "@/lib/formValidation";
import { conMisGrupos, datosDelUltimo, proximaVez, type DatosPartido } from "@/lib/datosPartido";
import { moverLimite, toDateTimeLocalValue } from "@/lib/dateUtils";
import { horarioInicial } from "@/lib/horarioFijo";
import { sugerirTitulo } from "@/lib/tituloPartido";
import { equiposDe, esEntreGrupos, hayQueInvitar, plazasTotales, quienDePartido, quienDeRegla, quienParaGuardar, SIN_NADIE, type QuienJuega } from "@/lib/quienJuega";
import {
  getSuggestedDefaultDateTime,
  validateIndividualEventDateTime,
  validateCierre,
  validateRecurrentHorarios,
} from "@/lib/convocatoriaSchedule";

const CATEGORIAS = [
  { value: "LIBRE", label: "Libre" },
  { value: "COMPETITIVO", label: "Competitivo" },
  { value: "AMISTOSO", label: "Amistoso" },
  { value: "ENTRENAMIENTO", label: "Entrenamiento" },
];

const DEFAULT_HORARIO: HorarioDia = horarioInicial();

/** Lo que comparten un partido suelto y uno fijo. */
interface DatosComunes {
  titulo: string;
  descripcion: string;
  deporteId: number;
  lugar: string;
  cupoMaximo: number;
  categoria: string;
}

const idsDeGrupos = (q: QuienJuega) => quienParaGuardar(q, 0).grupoEquipoIds.join();

const DIAS: Record<string, string> = {
  MO: "lunes",
  TU: "martes",
  WE: "miércoles",
  TH: "jueves",
  FR: "viernes",
  SA: "sábado",
  SU: "domingo",
};

export default function ConvocatoriaFormPage({ recurrente }: { recurrente?: boolean } = {}) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const isEditing = Boolean(id);
  const isRecurrent = !!recurrente;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deportes, setDeportes] = useState<Deporte[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);

  const [formData, setFormData] = useState(() => {
    const { fechaHora } = getSuggestedDefaultDateTime();
    return {
      titulo: "",
      descripcion: "",
      deporteId: 0,
      fechaHora,
      lugar: "",
      estado: "BORRADOR",
      cupoMaximo: 0,
      categoria: "",
      fechaLimiteInscripcion: "",
      manejoExcedente: "LISTA_ESPERA",
      duracionEstimadaMinutos: 90,
    };
  });

  const [recurrenteData, setRecurrenteData] = useState({
    titulo: "", descripcion: "", deporteId: 0, lugar: "", cupoMaximo: 0, categoria: "",
    rruleExpression: "FREQ=WEEKLY;BYDAY=MO", horariosPorDia: { MO: { ...DEFAULT_HORARIO } } as Record<string, HorarioDia>,
    estado: "ABIERTA",
    horasLimiteAntes: null as number | null,
    publicarAutomaticamente: true,
  });

  // null = no se pudieron cargar: al guardar no se tocan.
  const [reglas, setReglas] = useState<ReglaEditable[] | null>(isEditing ? null : []);

  const [quien, setQuien] = useState(SIN_NADIE);
  /** Los grupos al abrir el formulario: si no cambian no se mandan, y el servidor deja los equipos como están. */
  const [gruposIniciales, setGruposIniciales] = useState("");
  const { user } = useAuth();
  // Lo escrito en otra forma de crear el partido, si se viene de ahí.
  const escrito = (useLocation().state as { datos?: DatosPartido } | null)?.datos;
  // Un partido solo puede ser de un grupo que la persona organiza.
  const gruposOrganizados = grupos.filter((g) => g.puedeGestionar);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const [deportesRes, gruposRes] = await Promise.all([
          api.get<Deporte[]>("/api/deportes"),
          api.get<Grupo[]>("/api/grupos"),
        ]);
        setDeportes(deportesRes.data);
        setGrupos(gruposRes.data);

        if (deportesRes.data.length > 0 && !isEditing) {
          const ultimo = await api
            .get<Convocatoria[]>("/api/convocatorias")
            .then(({ data }) => datosDelUltimo(data, user?.id))
            .catch(() => null);
          const datos: DatosPartido = { ...ultimo, ...escrito };
          const comunes = {
            deporteId: deportesRes.data.find((d) => d.id === datos.deporteId)?.id ?? deportesRes.data[0].id,
            lugar: datos.lugar ?? "",
            cupoMaximo: datos.cupoMaximo ?? 10,
            titulo: datos.titulo ?? "",
          };
          const fechaHora = datos.fechaHora ?? (datos.hora ? toDateTimeLocalValue(proximaVez(datos.hora)) : null);
          setFormData(prev => ({ ...prev, ...comunes, fechaHora: fechaHora ?? prev.fechaHora }));
          setQuien(conMisGrupos(datos.quien, gruposRes.data.filter((g) => g.puedeGestionar)));
          setRecurrenteData(prev => {
            const elegida = datos.fechaHora ? new Date(datos.fechaHora) : null;
            const dia = elegida ? RRULE_DAYS[(elegida.getDay() + 6) % 7].value : "MO";
            const horaEvento = datos.fechaHora?.slice(11, 16) ?? datos.hora ?? DEFAULT_HORARIO.horaEvento;
            return {
              ...prev,
              ...comunes,
              rruleExpression: `FREQ=WEEKLY;BYDAY=${dia}`,
              horariosPorDia: { [dia]: horarioInicial(horaEvento) },
            };
          });
        }

        if (isEditing) {
          if (isRecurrent) {
            const { data } = await api.get<ConfiguracionRecurrente>(`/api/configuraciones-recurrentes/${id}`);
            const horarios = data.horariosPorDia || { DEFAULT: DEFAULT_HORARIO };
            setRecurrenteData({
              titulo: data.titulo, descripcion: data.descripcion || "", deporteId: data.deporteId, lugar: data.lugar || "",
              cupoMaximo: data.cupoMaximo * equiposDe(quienDeRegla(data)), categoria: data.categoria || "", rruleExpression: data.rruleExpression || "FREQ=WEEKLY;BYDAY=MO",
              horariosPorDia: horarios,
              estado: data.activo ? "ABIERTA" : "BORRADOR",
              horasLimiteAntes: data.horasLimiteAntes ?? null,
              publicarAutomaticamente: data.publicarAutomaticamente !== false,
            });
            const juega = quienDeRegla(data);
            setQuien(juega);
            setGruposIniciales(idsDeGrupos(juega));
            setReglas((data.reglas ?? []).map(aEditable));
          } else {
            const [{ data }, { data: info }] = await Promise.all([
              api.get<Convocatoria>(`/api/convocatorias/${id}`),
              api.get<InformacionPartido>(`/api/convocatorias/${id}/informacion`),
            ]);
            setReglas(info.reglas.filter((r) => r.origen === "PARTIDO").map(aEditable));
            setFormData({
              titulo: data.titulo, descripcion: data.descripcion || "", deporteId: data.deporteId ?? 0,
              fechaHora: data.fechaHora ? data.fechaHora.slice(0, 16) : "", lugar: data.lugar || "",
              estado: data.estado, cupoMaximo: plazasTotales(data), categoria: data.categoria || "",
              fechaLimiteInscripcion: data.fechaLimiteInscripcion ? data.fechaLimiteInscripcion.slice(0, 16) : "",
              manejoExcedente: data.manejoExcedente || "LISTA_ESPERA",
              duracionEstimadaMinutos: data.duracionEstimadaMinutos || 90,
            });
            const juega = quienDePartido(data);
            setQuien(juega);
            setGruposIniciales(idsDeGrupos(juega));
          }
        }
      } catch (err: unknown) {
        setError(getApiErrorMessage(err) || "No pudimos cargar el formulario.");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id, isEditing, isRecurrent]);

  const dirtySnapshot = useMemo(
    () => ({
      isRecurrent,
      formData,
      recurrenteData,
      quien,
      reglas,
    }),
    [isRecurrent, formData, recurrenteData, quien, reglas]
  );
  const { isDirty, checkDirty, resetSnapshot } = useFormDirty(dirtySnapshot);

  useEffect(() => {
    if (!loading) {
      resetSnapshot(dirtySnapshot);
    }
  }, [loading]);

  useEffect(() => {
    if (!loading) checkDirty(dirtySnapshot);
  }, [dirtySnapshot, loading]);

  const volverA = isRecurrent ? "/convocatorias?vista=fijos" : isEditing ? `/convocatorias/${id}` : "/convocatorias";

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirm({
        title: "Descartar cambios",
        description: "Lo que escribiste no se guardará.",
        confirmLabel: "Salir sin guardar",
        variant: "warning",
      });
      if (!ok) return;
    }
    navigate(volverA);
  };

  const handleRruleChange = (rrule: string) => {
    setRecurrenteData(prev => ({ ...prev, rruleExpression: rrule }));
  };

  const handleHorariosChange = (horarios: Record<string, HorarioDia>) => {
    setRecurrenteData(prev => ({ ...prev, horariosPorDia: horarios }));
  };

  const datos: DatosComunes = isRecurrent ? recurrenteData : formData;
  const deporteElegido = deportes.find((d) => d.id === (isRecurrent ? recurrenteData : formData).deporteId)?.nombre;
  const { freq, byday: diasFijos } = parseRrule(recurrenteData.rruleExpression || "FREQ=WEEKLY");
  const diasActivos = freq === "WEEKLY" ? diasFijos : freq === "DAILY" ? RRULE_DAYS.map((d) => d.value) : ["DEFAULT"];
  // Al cambiar de "cada semana" a "cada mes" quedan horarios de días que ya no cuentan.
  const horariosActivos = Object.fromEntries(diasActivos.map((d) => [d, recurrenteData.horariosPorDia[d] ?? DEFAULT_HORARIO]));
  const tituloSugerido = isRecurrent
    ? diasFijos.length === 1 && deporteElegido
      ? `${deporteElegido} del ${DIAS[diasFijos[0]]}`
      : `${deporteElegido ?? "Partido"} fijo`
    : sugerirTitulo(deporteElegido, formData.fechaHora ? new Date(formData.fechaHora) : null);

  /** Guarda el partido o la regla. `publicar` decide si queda visible o como borrador. */
  const guardar = async (publicar: boolean) => {
    setError("");
    const titulo = (isRecurrent ? recurrenteData.titulo : formData.titulo).trim() || tituloSugerido;

    if (isRecurrent) {
      if (!recurrenteData.deporteId) {
        setError("Elige un deporte.");
        return;
      }
      const horarioError = validateRecurrentHorarios(horariosActivos, diasActivos, recurrenteData.horasLimiteAntes);
      if (horarioError) {
        setError(horarioError);
        return;
      }
    } else {
      if (!formData.deporteId) {
        setError("Elige un deporte.");
        return;
      }
      const dateError = validateIndividualEventDateTime(formData.fechaHora);
      if (dateError) {
        setError(dateError);
        return;
      }
      const deadlineError = validateInscripcionDeadline(
        formData.fechaLimiteInscripcion,
        formData.fechaHora
      );
      if (deadlineError) {
        setError(deadlineError);
        return;
      }
    }

    const { grupoId, ...conQuien } = quienParaGuardar(quien, datos.cupoMaximo);
    const mismosGrupos = isEditing && esEntreGrupos(quien) && idsDeGrupos(quien) === gruposIniciales;
    const juegan = { ...conQuien, grupoEquipoIds: mismosGrupos ? null : conQuien.grupoEquipoIds };

    setSaving(true);
    try {
      if (isRecurrent) {
        const { estado: _estado, ...datosFijo } = recurrenteData;
        const payload = {
          ...datosFijo,
          ...juegan,
          grupoDestinoId: grupoId,
          horariosPorDia: horariosActivos,
          reglas: reglas && reglasParaGuardar(reglas),
          titulo,
          activo: publicar,
        };
        if (isEditing) {
          await api.put(`/api/configuraciones-recurrentes/${id}`, payload);
          toast.success("Partido fijo actualizado", "Se aplica a los próximos. Los que ya se crearon no cambian.");
        } else {
          await api.post("/api/configuraciones-recurrentes", payload);
          toast.success(
            publicar ? "Partido fijo activado" : "Partido fijo en pausa",
            publicar ? "Los partidos se crearán solos." : "Actívalo cuando quieras."
          );
        }
      } else {
        const payload = {
          ...formData,
          ...juegan,
          grupoId,
          reglas: reglas && reglasParaGuardar(reglas),
          titulo,
          estado: publicar ? "ABIERTA" : "BORRADOR",
          fechaHora: formData.fechaHora + ":00",
          fechaLimiteInscripcion: formData.fechaLimiteInscripcion ? formData.fechaLimiteInscripcion + ":00" : null,
          sinFechaLimite: !formData.fechaLimiteInscripcion,
        };
        if (isEditing) {
          await api.put(`/api/convocatorias/${id}`, payload);
          if (publicar && formData.estado === "BORRADOR") await api.put(`/api/convocatorias/${id}/abrir`);
          toast.success(publicar && formData.estado === "BORRADOR" ? "Partido publicado" : "Cambios guardados", titulo);
          navigate(`/convocatorias/${id}`, { replace: true });
        } else {
          const { data } = await api.post<Convocatoria>("/api/convocatorias", payload);
          toast.success(
            publicar ? "Partido publicado" : "Borrador guardado",
            !publicar ? "Solo lo ves tú hasta que lo publiques." : hayQueInvitar(quien) ? "Falta mandar el enlace." : "Ya se puede responder."
          );
          navigate(`/convocatorias/${data.id}`, { replace: true, state: { invitar: publicar && hayQueInvitar(quien) } });
        }
        return;
      }
      navigate(volverA, { replace: true });
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err) || "Error al guardar";
      toast.error("No se pudo guardar", msg);
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <FormPageSkeleton />;
  }

  const cambiar = (cambios: Partial<DatosComunes>) =>
    isRecurrent
      ? setRecurrenteData((prev) => ({ ...prev, ...cambios }))
      : setFormData((prev) => ({ ...prev, ...cambios }));

  const porGrupos = esEntreGrupos(quien);
  const esBorrador = !isRecurrent && isEditing && formData.estado === "BORRADOR";
  const cambiarFecha = (fechaHora: string) =>
    setFormData((prev) => ({
      ...prev,
      fechaHora,
      fechaLimiteInscripcion: moverLimite(prev.fechaLimiteInscripcion, prev.fechaHora, fechaHora),
    }));

  return (
    <div className="page-shell page-shell--narrow space-y-6">
      <PageHeader title={!isEditing ? "Crear partido" : isRecurrent ? "Editar partido fijo" : "Editar partido"} />
      {!isEditing && (
        <ModosCrear
          datos={{
            deporteId: datos.deporteId,
            lugar: datos.lugar,
            cupoMaximo: datos.cupoMaximo,
            titulo: datos.titulo,
            quien,
            fechaHora: isRecurrent ? undefined : formData.fechaHora,
            hora: isRecurrent ? Object.values(recurrenteData.horariosPorDia)[0]?.horaEvento : formData.fechaHora.slice(11, 16),
          }}
        />
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void guardar(isRecurrent ? recurrenteData.estado === "ABIERTA" : !isEditing || formData.estado === "ABIERTA" || esBorrador);
        }}
        noValidate
        className="space-y-8"
      >
        <CampoDeporte deportes={deportes} valor={datos.deporteId} onChange={(deporteId) => cambiar({ deporteId })} />

        <Pregunta titulo={isRecurrent ? "¿Cada cuánto?" : "¿Cuándo?"}>
          {isRecurrent ? (
            <RRuleBuilder
              value={recurrenteData.rruleExpression}
              horariosPorDia={recurrenteData.horariosPorDia}
              onRruleChange={handleRruleChange}
              onHorariosChange={handleHorariosChange}
            />
          ) : (
            <EventDateTimePicker value={formData.fechaHora} onChange={cambiarFecha} etiquetaHora="Hora del partido" />
          )}
        </Pregunta>

        {isRecurrent && (
          <>
            <Pregunta titulo="¿Hasta cuándo se puede confirmar?">
              <CierreFijoPicker
                value={recurrenteData.horasLimiteAntes}
                onChange={(horasLimiteAntes) => setRecurrenteData((prev) => ({ ...prev, horasLimiteAntes }))}
              />
              <FieldError
                message={Object.values(horariosActivos).map((h) => validateCierre(h, recurrenteData.horasLimiteAntes)).find(Boolean)}
              />
            </Pregunta>
            {!validateRecurrentHorarios(horariosActivos, diasActivos, recurrenteData.horasLimiteAntes) && (
              <ResumenFijo
                rrule={recurrenteData.rruleExpression}
                horarios={horariosActivos}
                horasLimite={recurrenteData.horasLimiteAntes}
                publicaSolo={recurrenteData.publicarAutomaticamente}
              />
            )}
          </>
        )}

        <CampoLugar valor={datos.lugar} onChange={(lugar) => cambiar({ lugar })} />

        <CampoQuienJuega valor={quien} grupos={gruposOrganizados} onChange={setQuien} editando={isEditing} seRepite={isRecurrent} />

        <CampoPlazas valor={datos.cupoMaximo} onChange={(cupoMaximo) => cambiar({ cupoMaximo })} equipos={equiposDe(quien)} />

        {reglas && (
          <details className="rounded-lg border border-border bg-card" open={isEditing || undefined}>
            <summary className="flex min-h-13 cursor-pointer items-center px-4 font-semibold">Reglas: hora de llegada y qué traer</summary>
            <div className="border-t border-border p-4">
              <ReglasEditor
                reglas={reglas}
                onChange={setReglas}
                deporteNombre={deporteElegido}
                grupoId={quien.grupo?.id ?? null}
              />
            </div>
          </details>
        )}

        <details className="rounded-lg border border-border bg-card" open={isEditing || undefined}>
          <summary className="flex min-h-13 cursor-pointer items-center px-4 font-semibold">Más opciones</summary>
          <div className="space-y-6 border-t border-border p-4">
            <CampoTexto id="titulo" label="Nombre" opcional>
              <Input id="titulo" maxLength={150} placeholder={tituloSugerido} value={datos.titulo} onChange={(e) => cambiar({ titulo: e.target.value })} />
            </CampoTexto>
            <CampoTexto id="descripcion" label="Algo que deban saber" opcional>
              <textarea
                id="descripcion"
                rows={3}
                placeholder="Traigan peto claro y oscuro"
                value={datos.descripcion}
                onChange={(e) => cambiar({ descripcion: e.target.value })}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-base placeholder:text-muted-foreground"
              />
            </CampoTexto>

            <Pregunta titulo="Tipo de partido" opcional>
              <PresetChips
                label="Tipo de partido"
                activeId={datos.categoria}
                options={CATEGORIAS.map((cat) => ({
                  id: cat.value,
                  label: cat.label,
                  onClick: () => cambiar({ categoria: datos.categoria === cat.value ? "" : cat.value }),
                }))}
              />
            </Pregunta>

            {!isRecurrent && (
              <>
                <Pregunta titulo="¿Hasta cuándo se puede confirmar?">
                  <InscripcionDeadlinePicker
                    value={formData.fechaLimiteInscripcion}
                    onChange={(fechaLimiteInscripcion) => setFormData({ ...formData, fechaLimiteInscripcion })}
                    fechaEvento={formData.fechaHora}
                  />
                </Pregunta>
                <Pregunta titulo="¿Cuánto dura?">
                  <DuracionPicker
                    value={formData.duracionEstimadaMinutos}
                    onChange={(duracionEstimadaMinutos) => setFormData({ ...formData, duracionEstimadaMinutos })}
                  />
                </Pregunta>
                {formData.cupoMaximo > 0 && !porGrupos && (
                  <Pregunta titulo="Si se llena">
                    <PresetChips
                      label="Qué hacer si se llena"
                      activeId={formData.manejoExcedente}
                      options={[
                        {
                          id: "LISTA_ESPERA",
                          label: "Lista de espera",
                          onClick: () => setFormData({ ...formData, manejoExcedente: "LISTA_ESPERA" }),
                        },
                        {
                          id: "COMODIN",
                          label: "Van sin equipo",
                          onClick: () => setFormData({ ...formData, manejoExcedente: "COMODIN" }),
                        },
                      ]}
                    />
                  </Pregunta>
                )}
              </>
            )}

            {isRecurrent && (
              <label className="relative flex cursor-pointer items-start gap-3 text-sm">
                <Checkbox
                  checked={recurrenteData.publicarAutomaticamente}
                  onCheckedChange={(v) => setRecurrenteData({ ...recurrenteData, publicarAutomaticamente: v === true })}
                />
                <span>
                  <span className="block font-semibold">Publicar cada partido automáticamente</span>
                  <span className="block text-muted-foreground">
                    {recurrenteData.publicarAutomaticamente
                      ? "Se ve cuando empiezan las confirmaciones, sin que hagas nada."
                      : "Se crea como borrador y lo publicas tú."}
                  </span>
                </span>
              </label>
            )}
          </div>
        </details>

        <BarraEnviar error={error}>
          <Button type="submit" size="lg" disabled={saving}>
            {saving ? <Spinner /> : (!isEditing || esBorrador) && <Send aria-hidden />}
            {esBorrador ? "Publicar" : isEditing ? "Guardar cambios" : isRecurrent ? "Crear y activar" : "Publicar partido"}
          </Button>
          {(!isEditing || esBorrador) && (
            <Button type="button" size="lg" variant="outline" disabled={saving} onClick={() => guardar(false)}>
              {isRecurrent ? "Guardar en pausa" : "Guardar borrador"}
            </Button>
          )}
          {isEditing && (
            <Button type="button" size="lg" variant="ghost" onClick={handleCancel}>
              Cancelar
            </Button>
          )}
        </BarraEnviar>
      </form>
    </div>
  );
}
