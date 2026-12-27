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
import { Check, Search, Send, X } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import type { Convocatoria, Deporte, Grupo, HorarioDia, InformacionPartido, Regla, ReglaEditable } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { useUsuarioDirectory, MIN_BUSQUEDA_USUARIOS } from "@/hooks/useUsuarioDirectory";
import { hasAnyPermission } from "@/lib/permissions";
import { useToast } from "@/components/ui/toast";
import { PlayerIdentity } from "@/components/ui/player-identity";
import { EventDateTimePicker } from "@/components/convocatoria/EventDateTimePicker";
import { InscripcionDeadlinePicker } from "@/components/convocatoria/InscripcionDeadlinePicker";
import { TeamFormationFields } from "@/components/convocatoria/TeamFormationFields";
import { GrupoSearchSelect } from "@/components/convocatoria/GrupoSearchSelect";
import {
  BarraEnviar,
  CampoDeporte,
  CampoLugar,
  CampoPlazas,
  CampoTexto,
  Pregunta,
} from "@/components/crear/campos";
import { ModosCrear } from "@/components/crear/ModosCrear";
import { ReglasEditor } from "@/components/reglas/ReglasEditor";
import { aEditable, reglasParaGuardar } from "@/lib/reglas";
import { PresetChips, chipClass } from "@/components/ui/preset-chips";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useFormDirty } from "@/hooks/useFormDirty";
import { validateInscripcionDeadline } from "@/lib/formValidation";
import { datosDelUltimo, proximaVez, type DatosPartido } from "@/lib/datosPartido";
import { toDateTimeLocalValue } from "@/lib/dateUtils";
import { sugerirTitulo } from "@/lib/tituloPartido";
import { cn } from "@/lib/utils";
import {
  getSuggestedDefaultDateTime,
  validateIndividualEventDateTime,
  validateRecurrentHorarios,
} from "@/lib/convocatoriaSchedule";

const CATEGORIAS = [
  { value: "LIBRE", label: "Libre" },
  { value: "COMPETITIVO", label: "Competitivo" },
  { value: "AMISTOSO", label: "Amistoso" },
  { value: "ENTRENAMIENTO", label: "Entrenamiento" },
];

const DEFAULT_HORARIO: HorarioDia = { horaApertura: "08:00", horaEvento: "20:00", duracionMinutos: 90 };

/** Lo que comparten un partido suelto y uno fijo. */
interface DatosComunes {
  titulo: string;
  descripcion: string;
  deporteId: number;
  lugar: string;
  cupoMaximo: number;
  categoria: string;
  modoFormacion: string;
}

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
      modoFormacion: "BALANCEADO",
      duracionEstimadaMinutos: 90,
    };
  });

  const [recurrenteData, setRecurrenteData] = useState({
    titulo: "", descripcion: "", deporteId: 0, lugar: "", cupoMaximo: 0, categoria: "",
    rruleExpression: "FREQ=WEEKLY;BYDAY=MO", horariosPorDia: { MO: { ...DEFAULT_HORARIO } } as Record<string, HorarioDia>,
    grupoDestinoId: "0", estado: "ABIERTA",
    modoFormacion: "BALANCEADO",
    horasLimiteAntes: null as number | null,
    publicarAutomaticamente: true,
  });

  // null = no se pudieron cargar: al guardar no se tocan.
  const [reglas, setReglas] = useState<ReglaEditable[] | null>(isEditing ? null : []);

  const [invitationMode, setInvitationMode] = useState<"NONE" | "GROUP" | "MANUAL">("NONE");
  const [selectedGrupoId, setSelectedGrupoId] = useState<string>("");
  const [selectedGrupoEquipoIds, setSelectedGrupoEquipoIds] = useState<number[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const directorio = useUsuarioDirectory(userSearchQuery);
  const { hasPermission, user } = useAuth();
  // Lo escrito en otra forma de crear el partido, si se viene de ahí.
  const escrito = (useLocation().state as { datos?: DatosPartido } | null)?.datos;
  // Un evento solo puede dirigirse a grupos que la persona organiza (salvo gestores globales).
  const canUseAnyGrupo = hasAnyPermission(hasPermission, "editar_convocatorias", "editar_grupos");
  const gruposOrganizados = canUseAnyGrupo ? grupos : grupos.filter((g) => g.puedeGestionar);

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
          const grupo = gruposRes.data.find((g) => g.id === datos.grupoId && (canUseAnyGrupo || g.puedeGestionar));
          const fechaHora = datos.fechaHora ?? (datos.hora ? toDateTimeLocalValue(proximaVez(datos.hora)) : null);
          setFormData(prev => ({ ...prev, ...comunes, fechaHora: fechaHora ?? prev.fechaHora }));
          if (grupo) {
            setInvitationMode("GROUP");
            setSelectedGrupoId(String(grupo.id));
          }
          setRecurrenteData(prev => {
            const elegida = datos.fechaHora ? new Date(datos.fechaHora) : null;
            const dia = elegida ? RRULE_DAYS[(elegida.getDay() + 6) % 7].value : "MO";
            const horaEvento = datos.fechaHora?.slice(11, 16) ?? datos.hora ?? DEFAULT_HORARIO.horaEvento;
            const horario = horaEvento > DEFAULT_HORARIO.horaApertura
              ? { ...DEFAULT_HORARIO, horaEvento }
              : { ...DEFAULT_HORARIO, horaEvento, horaApertura: "00:00" };
            return {
              ...prev,
              ...comunes,
              grupoDestinoId: grupo ? String(grupo.id) : "0",
              rruleExpression: `FREQ=WEEKLY;BYDAY=${dia}`,
              horariosPorDia: { [dia]: horario },
            };
          });
        }

        if (isEditing) {
          if (isRecurrent) {
            const { data } = await api.get(`/api/configuraciones-recurrentes/${id}`);
            const horarios = data.horariosPorDia || { DEFAULT: DEFAULT_HORARIO };
            setRecurrenteData({
              titulo: data.titulo, descripcion: data.descripcion || "", deporteId: data.deporteId, lugar: data.lugar || "",
              cupoMaximo: data.cupoMaximo || 0, categoria: data.categoria || "", rruleExpression: data.rruleExpression || "FREQ=WEEKLY;BYDAY=MO",
              horariosPorDia: horarios,
              grupoDestinoId: data.grupoDestinoId || "", estado: data.activo ? "ABIERTA" : "BORRADOR",
              modoFormacion: data.modoFormacion || "BALANCEADO",
              horasLimiteAntes: data.horasLimiteAntes ?? null,
              publicarAutomaticamente: data.publicarAutomaticamente !== false,
            });
            setSelectedGrupoEquipoIds(data.grupoEquipoIds || []);
            setReglas((data.reglas as Regla[]).map(aEditable));
          } else {
            const [{ data }, { data: info }] = await Promise.all([
              api.get(`/api/convocatorias/${id}`),
              api.get<InformacionPartido>(`/api/convocatorias/${id}/informacion`),
            ]);
            setReglas(info.reglas.filter((r) => r.origen === "PARTIDO").map(aEditable));
            setFormData({
              titulo: data.titulo, descripcion: data.descripcion || "", deporteId: data.deporteId,
              fechaHora: data.fechaHora ? data.fechaHora.slice(0, 16) : "", lugar: data.lugar || "",
              estado: data.estado, cupoMaximo: data.cupoMaximo || 0, categoria: data.categoria || "",
              fechaLimiteInscripcion: data.fechaLimiteInscripcion ? data.fechaLimiteInscripcion.slice(0, 16) : "",
              manejoExcedente: data.manejoExcedente || "LISTA_ESPERA",
              modoFormacion: data.modoFormacion || "BALANCEADO",
              duracionEstimadaMinutos: data.duracionEstimadaMinutos || 90,
            });
            setSelectedGrupoEquipoIds((data.gruposEquipo || []).map((rel: { grupoId: number }) => rel.grupoId));
            if (data.tipoInvitacion === "GRUPO") {
              setInvitationMode("GROUP");
              setSelectedGrupoId(data.grupoId ? String(data.grupoId) : "");
            } else if (data.tipoInvitacion === "MANUAL") {
              setInvitationMode("MANUAL");
            } else {
              setInvitationMode("NONE");
            }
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
      invitationMode,
      selectedGrupoId,
      selectedGrupoEquipoIds,
      selectedUserIds,
      reglas,
    }),
    [isRecurrent, formData, recurrenteData, invitationMode, selectedGrupoId, selectedGrupoEquipoIds, selectedUserIds, reglas]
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

  const handleUserSelect = (userId: number) => {
    setSelectedUserIds(prev => prev.includes(userId) ? prev.filter(uid => uid !== userId) : [...prev, userId]);
  };

  const handleGrupoEquipoSelect = (grupoId: number) => {
    setSelectedGrupoEquipoIds(prev =>
      prev.includes(grupoId) ? prev.filter(id => id !== grupoId) : [...prev, grupoId]
    );
  };

  const deporteElegido = deportes.find((d) => d.id === (isRecurrent ? recurrenteData : formData).deporteId)?.nombre;
  const diasFijos = parseRrule(recurrenteData.rruleExpression || "FREQ=WEEKLY").byday;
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
      const parsedRrule = parseRrule(recurrenteData.rruleExpression || "FREQ=WEEKLY");
      const activeKeys: string[] = [];
      if (parsedRrule.freq === "WEEKLY") {
        activeKeys.push(...parsedRrule.byday);
      } else if (parsedRrule.freq === "DAILY") {
        activeKeys.push(...RRULE_DAYS.map(d => d.value));
      } else {
        activeKeys.push("DEFAULT");
      }

      const horarioError = validateRecurrentHorarios(recurrenteData.horariosPorDia, activeKeys);
      if (horarioError) {
        setError(horarioError);
        return;
      }
      if (recurrenteData.modoFormacion === "EQUIPOS_POR_GRUPO" && selectedGrupoEquipoIds.length < 2) {
        setError("Elige al menos dos grupos para jugar grupo contra grupo.");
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

    if (!isRecurrent) {
      if (formData.modoFormacion === "EQUIPOS_POR_GRUPO") {
        // En equipos por grupo, los grupos participantes definen el acceso:
        // no se usa el modo de invitación (abierto/grupo/manual).
        if (selectedGrupoEquipoIds.length < 2) {
          setError("Elige al menos dos grupos para jugar grupo contra grupo.");
          return;
        }
      } else {
        if (invitationMode === "GROUP" && !selectedGrupoId) {
          setError("Elige el grupo que puede ir.");
          return;
        }
        if (invitationMode === "MANUAL" && selectedUserIds.length === 0) {
          setError("Elige al menos a una persona.");
          return;
        }
      }
    }

    setSaving(true);
    try {
      if (isRecurrent) {
        const { estado: _estado, ...datosFijo } = recurrenteData;
        const esEquiposPorGrupo = recurrenteData.modoFormacion === "EQUIPOS_POR_GRUPO";
        const payload = {
          ...datosFijo,
          reglas: reglas && reglasParaGuardar(reglas),
          titulo,
          activo: publicar,
          // En equipos por grupo el acceso lo definen los grupos participantes (sin grupo destino).
          grupoDestinoId: esEquiposPorGrupo
            ? null
            : recurrenteData.grupoDestinoId && recurrenteData.grupoDestinoId !== "0"
              ? Number(recurrenteData.grupoDestinoId)
              : null,
          grupoEquipoIds: esEquiposPorGrupo ? selectedGrupoEquipoIds : [],
        };
        if (isEditing) {
          await api.put(`/api/configuraciones-recurrentes/${id}`, payload);
          toast.success("Partido fijo actualizado", titulo);
        } else {
          await api.post("/api/configuraciones-recurrentes", payload);
          toast.success(
            publicar ? "Partido fijo activado" : "Partido fijo en pausa",
            publicar ? "Los partidos se crearán solos." : "Actívalo cuando quieras."
          );
        }
      } else {
        const isEquiposPorGrupo = formData.modoFormacion === "EQUIPOS_POR_GRUPO";
        // En equipos por grupo el acceso lo definen los grupos participantes
        // (el backend rechaza a externos), por lo que no hay modo de invitación.
        const tipoInvitacion = isEquiposPorGrupo
          ? "ABIERTA"
          : invitationMode === "NONE" ? "ABIERTA" : invitationMode === "GROUP" ? "GRUPO" : "MANUAL";
        const payload = {
          ...formData,
          reglas: reglas && reglasParaGuardar(reglas),
          titulo,
          estado: publicar ? "ABIERTA" : "BORRADOR",
          fechaHora: formData.fechaHora + ":00",
          fechaLimiteInscripcion: formData.fechaLimiteInscripcion ? formData.fechaLimiteInscripcion + ":00" : null,
          tipoInvitacion,
          grupoId: !isEquiposPorGrupo && invitationMode === "GROUP" && selectedGrupoId ? Number(selectedGrupoId) : null,
          grupoEquipoIds: isEquiposPorGrupo ? selectedGrupoEquipoIds : [],
        };
        let createdId: number;
        if (isEditing) {
          const { data } = await api.put(`/api/convocatorias/${id}`, payload);
          createdId = data.id;
          if (publicar && formData.estado === "BORRADOR") await api.put(`/api/convocatorias/${id}/abrir`);
          toast.success(publicar && formData.estado === "BORRADOR" ? "Partido publicado" : "Cambios guardados", titulo);
        } else {
          const { data } = await api.post("/api/convocatorias", payload);
          createdId = data.id;
        }
        if (!isEditing && createdId) {
          let userIdsToInvite: number[] = [];
          if (isEquiposPorGrupo) {
            // Pre-invitar (como pendientes) a los miembros de todos los grupos participantes.
            const memberSet = new Set<number>();
            selectedGrupoEquipoIds.forEach((gid) => {
              const grp = grupos.find(g => g.id === gid);
              grp?.miembroIds?.forEach(mid => memberSet.add(mid));
            });
            userIdsToInvite = [...memberSet];
          } else if (invitationMode === "GROUP" && selectedGrupoId) {
            const targetGrp = grupos.find(g => g.id === Number(selectedGrupoId));
            if (targetGrp && targetGrp.miembroIds) userIdsToInvite = targetGrp.miembroIds;
          } else if (invitationMode === "MANUAL") {
            userIdsToInvite = selectedUserIds;
          }
          if (userIdsToInvite.length > 0) {
            await api.post(`/api/convocatorias/${createdId}/asistencias/bulk`, userIdsToInvite);
          }
          const invitados = userIdsToInvite.length;
          toast.success(
            publicar ? "Partido publicado" : "Borrador guardado",
            !publicar
              ? "Solo lo ves tú hasta que lo publiques."
              : invitados > 0
                ? `${invitados === 1 ? "1 persona ya lo ve" : `${invitados} personas ya lo ven`} en su inicio.`
                : "Ya se puede responder."
          );
        }
        navigate(`/convocatorias/${createdId}`, { replace: true });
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

  const datos = isRecurrent ? recurrenteData : formData;
  const cambiar = (cambios: Partial<DatosComunes>) =>
    isRecurrent
      ? setRecurrenteData((prev) => ({ ...prev, ...cambios }))
      : setFormData((prev) => ({ ...prev, ...cambios }));

  const porGrupos = datos.modoFormacion === "EQUIPOS_POR_GRUPO";
  const esBorrador = !isRecurrent && isEditing && formData.estado === "BORRADOR";
  const horasLimite = recurrenteData.horasLimiteAntes;
  const horasHabituales = [1, 3, 24];

  return (
    <div className="page-shell page-shell--narrow space-y-6">
      <PageHeader title={!isEditing ? "Crear partido" : isRecurrent ? "Editar partido fijo" : "Editar partido"} />
      {!isEditing && (
        <ModosCrear
          datos={{
            deporteId: datos.deporteId,
            lugar: datos.lugar,
            cupoMaximo: porGrupos ? undefined : datos.cupoMaximo,
            titulo: datos.titulo,
            grupoId: Number(isRecurrent ? recurrenteData.grupoDestinoId : invitationMode === "GROUP" && selectedGrupoId) || null,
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
            <EventDateTimePicker value={formData.fechaHora} onChange={(fechaHora) => setFormData({ ...formData, fechaHora })} />
          )}
        </Pregunta>

        <CampoLugar valor={datos.lugar} onChange={(lugar) => cambiar({ lugar })} />

        <TeamFormationFields
          modoFormacion={datos.modoFormacion}
          onModoFormacionChange={(modoFormacion) => cambiar({ modoFormacion })}
          grupos={grupos}
          selectedGrupoIds={selectedGrupoEquipoIds}
          onToggleGrupo={handleGrupoEquipoSelect}
          onClearGrupos={() => setSelectedGrupoEquipoIds([])}
        />

        <CampoPlazas valor={datos.cupoMaximo} onChange={(cupoMaximo) => cambiar({ cupoMaximo })} porEquipo={porGrupos} />

        {isRecurrent && !porGrupos && (
          <Pregunta titulo="¿Quién puede ir?">
            <select
              aria-label="Quién puede ir"
              value={String(recurrenteData.grupoDestinoId || "0")}
              onChange={(e) => setRecurrenteData({ ...recurrenteData, grupoDestinoId: e.target.value })}
              className="select-native h-11 w-full rounded-md border border-input pl-3 text-base"
            >
              <option value="0">Cualquiera que juegue este deporte</option>
              {gruposOrganizados.map((g) => (
                <option key={g.id} value={g.id}>
                  Solo el grupo {g.nombre}
                </option>
              ))}
            </select>
          </Pregunta>
        )}

        {!isRecurrent && !isEditing && !porGrupos && (
          <Pregunta titulo="¿Quién puede ir?" ayuda="No se puede cambiar después.">
            <PresetChips
              label="Quién puede ir"
              activeId={invitationMode}
              options={[
                { id: "NONE", label: "Cualquiera", onClick: () => setInvitationMode("NONE") },
                { id: "GROUP", label: "Un grupo", onClick: () => setInvitationMode("GROUP") },
                { id: "MANUAL", label: "Elijo yo", onClick: () => setInvitationMode("MANUAL") },
              ]}
            />

            {invitationMode === "GROUP" && (
              <GrupoSearchSelect
                grupos={gruposOrganizados}
                selectedIds={selectedGrupoId ? [Number(selectedGrupoId)] : []}
                onToggle={(gid) => setSelectedGrupoId(String(gid) === selectedGrupoId ? "" : String(gid))}
              />
            )}

            {invitationMode === "MANUAL" && (
              <>
                {selectedUserIds.length > 0 && (
                  <ul className="flex flex-wrap gap-2" aria-label="Personas elegidas">
                    {selectedUserIds.map((uid) => {
                      const persona = directorio.getUsuario(uid);
                      return (
                        persona && (
                          <li key={uid}>
                            <button
                              type="button"
                              onClick={() => handleUserSelect(uid)}
                              aria-label={`Quitar a ${persona.nombre}`}
                              className={chipClass(true)}
                            >
                              {persona.nombre} <X size={16} aria-hidden />
                            </button>
                          </li>
                        )
                      );
                    })}
                  </ul>
                )}
                <div className="relative">
                  <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    aria-label="Buscar personas"
                    placeholder="Buscar por nombre o usuario"
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-input bg-card">
                  {directorio.resultados.map((u) => {
                    const elegido = selectedUserIds.includes(u.id);
                    return (
                      <li key={u.id}>
                        <button
                          type="button"
                          aria-pressed={elegido}
                          onClick={() => handleUserSelect(u.id)}
                          className={cn(
                            "flex min-h-13 w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline-offset-[-2px]",
                            elegido ? "bg-primary-soft" : "hover:bg-accent"
                          )}
                        >
                          <PlayerIdentity nombre={u.nombre} username={u.username} variant="list" className="flex-1" />
                          <span
                            aria-hidden
                            className={cn(
                              "grid size-[22px] shrink-0 place-items-center rounded-sm border",
                              elegido ? "border-primary bg-primary text-primary-foreground" : "border-input"
                            )}
                          >
                            {elegido && <Check size={16} />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                  {directorio.resultados.length === 0 && (
                    <li className="px-4 py-3 text-sm text-muted-foreground">
                      {directorio.needsMoreChars
                        ? `Escribe al menos ${MIN_BUSQUEDA_USUARIOS} letras.`
                        : directorio.searching
                          ? "Buscando…"
                          : "No encontramos a nadie con ese nombre."}
                    </li>
                  )}
                </ul>
              </>
            )}
          </Pregunta>
        )}

        {reglas && (
          <details className="rounded-lg border border-border bg-card" open={isEditing || undefined}>
            <summary className="flex min-h-13 cursor-pointer items-center px-4 font-semibold">Reglas: hora de llegada y qué traer</summary>
            <div className="border-t border-border p-4">
              <ReglasEditor
                reglas={reglas}
                onChange={setReglas}
                deporteNombre={deporteElegido}
                grupoId={porGrupos ? null : Number(isRecurrent ? recurrenteData.grupoDestinoId : invitationMode === "GROUP" && selectedGrupoId) || null}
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

            <Pregunta titulo="¿Hasta cuándo se confirma?">
              {isRecurrent ? (
                <>
                  <PresetChips
                    label="Cierre de confirmaciones"
                    activeId={horasLimite == null ? "nunca" : String(horasLimite)}
                    options={[
                      { id: "nunca", label: "Hasta que empiece", onClick: () => setRecurrenteData({ ...recurrenteData, horasLimiteAntes: null }) },
                      ...horasHabituales.map((h) => ({
                        id: String(h),
                        label: h === 24 ? "1 día antes" : `${h} h antes`,
                        onClick: () => setRecurrenteData({ ...recurrenteData, horasLimiteAntes: h }),
                      })),
                    ]}
                  />
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Input
                      type="number"
                      min={0}
                      max={168}
                      inputMode="numeric"
                      value={horasLimite ?? ""}
                      onChange={(e) => {
                        const v = e.target.value === "" ? null : Math.min(168, Math.max(0, parseInt(e.target.value) || 0));
                        setRecurrenteData({ ...recurrenteData, horasLimiteAntes: v });
                      }}
                      className="w-20"
                    />
                    horas antes de cada partido
                  </label>
                </>
              ) : (
                <InscripcionDeadlinePicker
                  value={formData.fechaLimiteInscripcion}
                  onChange={(fechaLimiteInscripcion) => setFormData({ ...formData, fechaLimiteInscripcion })}
                  fechaEvento={formData.fechaHora}
                />
              )}
            </Pregunta>

            {!isRecurrent && (
              <>
                <CampoTexto id="duracion" label="Duración en minutos">
                  <Input
                    id="duracion"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={15}
                    value={formData.duracionEstimadaMinutos}
                    onChange={(e) => setFormData({ ...formData, duracionEstimadaMinutos: parseInt(e.target.value) || 90 })}
                    className="w-28"
                  />
                </CampoTexto>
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
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <Checkbox
                  checked={recurrenteData.publicarAutomaticamente}
                  onCheckedChange={(v) => setRecurrenteData({ ...recurrenteData, publicarAutomaticamente: v === true })}
                />
                <span>
                  <span className="block font-semibold">Publicar cada partido solo</span>
                  <span className="block text-muted-foreground">
                    {recurrenteData.publicarAutomaticamente
                      ? "Se abre a la hora que elegiste, sin que hagas nada."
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
