export type AutoAceptacionModo = "OFF" | "HOY" | "DIA" | "DESDE_FECHA_HORA";

export interface AutoAceptacionConfig {
  modo: AutoAceptacionModo | string;
  referencia?: string | null;
  activa: boolean;
  resumen: string;
  pendientesAplicables: number;
  pendientesAplicados?: number;
}

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  username?: string;
  numeroCamiseta?: number;
  roles?: string[];
  permissions?: string[];
  activo?: boolean;
  fechaCreacion?: string;
  posiciones?: UsuarioPosicionDto[];
  autoAceptacionModo?: string;
  autoAceptacionResumen?: string;
  autoAceptacionActiva?: boolean;
}

export interface RolesSistema {
  id: number;
  nombre: string;
}

export interface PermisosSistema {
  id: number;
  clave: string;
  descripcion: string;
  modulo?: string;
}

export interface Deporte {
  id: number;
  nombre: string;
  esPorEquipos?: boolean;
  minJugadoresPorBando?: number;
  maxJugadoresPorBando?: number;
}

export interface PosicionesDeporte {
  id: number;
  deporteId: number;
  nombre: string;
  abreviatura: string;
  categoriaLinea?: string;
}

export type TipoInvitacion = "ABIERTA" | "GRUPO" | "MANUAL";
export type ModoFormacion = "BALANCEADO" | "EQUIPOS_POR_GRUPO";

export interface Opcion {
  id: number;
  nombre: string;
}

export enum EstadoConvocatoria {
  BORRADOR = "BORRADOR",
  ABIERTA = "ABIERTA",
  EN_PROGRESO = "EN_PROGRESO",
  FINALIZADA = "FINALIZADA",
  CANCELADA = "CANCELADA",
}

export interface Convocatoria {
  id: number;
  titulo: string;
  descripcion?: string;
  deporteId?: number;
  deporteNombre?: string;
  lugar?: string;
  estado: EstadoConvocatoria;
  creadoPorId?: number;
  creadoPorNombre?: string;
  cupoMaximo?: number;
  categoria?: string;
  fechaCreacion?: string;
  fechaAperturaInscripcion?: string;
  fechaLimiteInscripcion?: string;
  fechaHora?: string;
  fechaHoraFin?: string;
  duracionEstimadaMinutos?: number;
  configuracionRecurrenteId?: number;
  manejoExcedente?: string;
  deporteEsPorEquipos?: boolean;
  tipoInvitacion?: TipoInvitacion;
  modoFormacion?: ModoFormacion;
  grupoId?: number | null;
  grupoNombre?: string | null;
  /** El primero es el que organiza. */
  gruposEquipo?: ConvocatoriaGrupoEquipo[];
  /** Es entre grupos y todavía no hay rival. */
  faltaRival?: boolean;
  /** Grupos que aún no han aceptado; solo al consultar un partido concreto. */
  rivalesPendientes?: Opcion[];
  puedeVer?: boolean;
  puedeInscribirse?: boolean;
  /** Lo organizo o tengo permiso para cambiarlo. */
  puedeGestionar?: boolean;
  /** BORRADOR con fecha de evento ya pasada */
  fechaEventoPasada?: boolean;
  /** Si el borrador puede publicarse (PUT /abrir) */
  puedePublicarse?: boolean;
  /** La fecha límite para confirmar ya pasó */
  inscripcionCerrada?: boolean;
  /** Cuántas personas han dicho que van */
  confirmados?: number;
  /** Mi respuesta; ausente si todavía no tengo registro */
  miEstado?: EstadoAsistencia | null;
  miAsistenciaId?: number | null;
  /** Cuántos minutos antes hay que llegar, si las reglas lo piden */
  minutosAntes?: number | null;
}

export interface ConvocatoriaGrupoEquipo {
  id: number;
  convocatoriaId: number;
  grupoId: number;
  grupoNombre: string;
  equipoId: number;
  nombreEquipo: string;
  orden: number;
}

export interface BandoConvocatoria {
  id: number;
  convocatoriaId: number;
  nombre: string;
  color?: string;
}

export enum EstadoAsistencia {
  ASISTIRE = "ASISTIRE",
  NO_ASISTIRE = "NO_ASISTIRE",
  PENDIENTE = "PENDIENTE",
  LISTA_ESPERA = "LISTA_ESPERA",
}

export type TipoConfirmacion = "TITULAR" | "ESPERA";

export interface Asistencia {
  id: number;
  convocatoriaId: number;
  convocatoriaTitulo?: string;
  convocatoriaFechaHora?: string;
  convocatoriaFechaHoraFin?: string;
  convocatoriaEstado?: string;
  convocatoriaLugar?: string;
  convocatoriaDeporteNombre?: string;
  usuarioId: number | null;
  usuarioNombre?: string | null;
  usuarioUsername?: string | null;
  nombreExterno: string | null;
  invitadoPorId: number | null;
  invitadoPorNombre?: string | null;
  estado: EstadoAsistencia;
  posicionPreferidaId: number | null;
  posicionPreferidaNombre?: string | null;
  posicionAsignadaId?: number | null;
  posicionAsignadaNombre?: string | null;
  bandoId: number | null;
  bandoNombre?: string | null;
  tipoConfirmacion?: TipoConfirmacion;
  numeroCamiseta?: number | null;
  fechaRespuesta: string;
  posicionesPreferidasIds?: number[];
  posicionesPreferidasNombres?: string[];
  autoAceptada?: boolean;
  /** Solo visible para quien organiza o invitó */
  telefonoExterno?: string | null;
  /** Se apuntó desde un enlace o QR */
  viaEnlace?: boolean;
}

export interface AuthState {
  token: string | null;
  email: string | null;
  nombre: string | null;
  roles: string[];
}

export interface Grupo {
  id: number;
  nombre: string;
  descripcion: string;
  creadoPorId: number;
  creadoPorNombre: string;
  miembroIds: number[];
  miembroNombres: string[];
  miembros?: GrupoMiembro[];
  puedeGestionar?: boolean;
  puedeAsignarOrganizadores?: boolean;
  /** Puede renombrar el grupo y editar su lista de miembros (creador o gestor global). */
  puedeEditar?: boolean;
  /** Puede eliminar el grupo (creador o gestor global). */
  puedeEliminar?: boolean;
  /** Lleva cuentas y caja chica. */
  cuentasActivas?: boolean;
  fechaCreacion: string;
}

export type RolGrupo = "CREADOR" | "ORGANIZADOR" | "JUGADOR";

export interface GrupoMiembro {
  id: number;
  nombre: string;
  /** "MM-dd" */
  cumpleanos?: string | null;
  username?: string;
  email: string;
  numeroCamiseta?: number;
  rolGrupo?: RolGrupo;
  posiciones?: UsuarioPosicionDto[];
  fechaFinSuspension?: string;
  motivoSuspension?: string;
}

export interface HorarioDia {
  horaApertura: string;
  horaEvento: string;
  duracionMinutos: number;
  /** Días antes del partido en que se abren las confirmaciones; sin valor, el mismo día. */
  diasAntes?: number | null;
}

export interface ConfiguracionRecurrente {
  id: number;
  titulo: string;
  descripcion?: string;
  deporteId: number;
  deporteNombre?: string;
  lugar?: string;
  cupoMaximo: number;
  categoria?: string;
  rruleExpression: string;
  horariosPorDia: Record<string, HorarioDia>;
  grupoDestinoId?: number | null;
  grupoDestinoNombre?: string;
  modoFormacion?: ModoFormacion;
  grupoEquipoIds?: number[];
  gruposEquipo?: Opcion[];
  tipoInvitacion?: TipoInvitacion;
  invitados?: Opcion[];
  activo: boolean;
  /** Cerrar confirmaciones X horas antes de cada partido */
  horasLimiteAntes?: number | null;
  /** Publicar cada partido solo a su hora de apertura */
  publicarAutomaticamente?: boolean;
  /** Solo al consultar una en concreto */
  reglas?: Regla[];
  creadoPorId?: number;
  fechaCreacion?: string;
}

// ── Partidos entre grupos ───────────────────────────────────────────

/** Cómo está el rival de un partido y qué puede hacer quien mira. */
export interface Reto {
  faltaRival: boolean;
  puedeElegirRival: boolean;
  /** Se les pidió jugar y no han contestado. */
  esperando: Opcion[];
  rechazaron: Opcion[];
  /** Mis grupos con los que puedo aceptar. */
  puedoAceptarCon: Opcion[];
  /** A alguno de ellos lo eligieron a propósito. */
  invitado: boolean;
  puedoRetirar: Opcion[];
}

export interface RetoPendiente {
  convocatoriaId: number;
  titulo: string;
  fechaHora: string;
  lugar?: string | null;
  porEquipo?: number | null;
  retador?: Opcion | null;
  grupo: Opcion;
}

export interface Rival extends Opcion {
  organiza: string;
  personas: number;
}

// ── Invitaciones por enlace/QR ──────────────────────────────────────

export interface InvitacionLink {
  token: string;
  path: string;
  convocatoriaId: number;
  grupoId?: number | null;
  grupoNombre?: string | null;
  unionDirecta: boolean;
  usos: number;
  expiraEn?: string | null;
  permiteSinRegistro: boolean;
}

export type EstadoInvitacion =
  | "VALIDA"
  | "COMPLETA"
  | "CERRADA"
  | "CADUCADA"
  | "CANCELADA"
  | "NO_PUBLICADA"
  | "INACTIVA";

export interface InvitacionPublica {
  token: string;
  estado: EstadoInvitacion;
  convocatoriaId: number;
  titulo: string;
  descripcion?: string | null;
  deporteNombre?: string | null;
  fechaHora?: string | null;
  duracionMinutos?: number | null;
  lugar?: string | null;
  cupoMaximo?: number | null;
  confirmados: number;
  listaEspera: boolean;
  fechaLimiteInscripcion?: string | null;
  invitadoPorNombre: string;
  minutosAntes?: number | null;
  /** Lo que paga cada persona, si hay que pagar */
  cuota?: number | null;
  reglas: Regla[];
  avisos: Aviso[];
  grupoId?: number | null;
  grupoNombre?: string | null;
  unionDirecta: boolean;
  permiteSinRegistro: boolean;
  /** Nombres de los grupos que juegan, si es entre grupos */
  gruposEquipo?: string[] | null;
  /** Quien organiza lo compartió para encontrar rival */
  buscaRival?: boolean | null;
  puedoAceptarCon?: Opcion[] | null;
  yaConfirmado?: boolean | null;
  yaMiembroGrupo?: boolean | null;
}

export interface InvitadoExternoResult {
  asistenciaId: number;
  codigoCancelacion: string;
  estado: EstadoAsistencia;
}

export interface AceptarInvitacionResult {
  convocatoriaId: number;
  asistenciaId: number;
  estado: EstadoAsistencia;
  grupo: "UNIDO" | "SOLICITUD_ENVIADA" | "YA_MIEMBRO" | "SIN_GRUPO";
  grupoNombre?: string | null;
}

export interface SolicitudGrupo {
  id: number;
  grupoId: number;
  grupoNombre: string;
  usuarioId: number;
  usuarioNombre: string;
  usuarioUsername?: string;
  invitadoPorNombre?: string | null;
  estado: "PENDIENTE" | "APROBADA" | "RECHAZADA";
  fechaCreacion: string;
}

export interface UsuarioPosicionDto {
  posicionId: number;
  posicionNombre: string;
  posicionAbreviatura?: string;
  deporteId: number;
  deporteNombre: string;
  prioridad: number;
}

// ── Reglas y avisos ─────────────────────────────────────────────────

export type TipoRegla = "LLEGADA" | "TRAER" | "NO_TRAER" | "OTRA";

export interface Regla {
  id: number;
  tipo: TipoRegla;
  texto?: string | null;
  motivo?: string | null;
  minutosAntes?: number | null;
  obligatoria: boolean;
  /** De dónde sale: del propio partido, del partido fijo o del grupo. */
  origen: "PARTIDO" | "FIJO" | "GRUPO";
  grupoNombre?: string | null;
}

/** Regla en un formulario; sin `id` si es nueva. */
export interface ReglaEditable {
  id?: number;
  tipo: TipoRegla;
  texto: string;
  motivo: string;
  minutosAntes: number | null;
  obligatoria: boolean;
}

export interface Aviso {
  id: number;
  texto: string;
  importante: boolean;
  /** Lo creó la aplicación al cambiar la hora o el lugar. */
  automatico: boolean;
  autorNombre?: string | null;
  fecha: string;
}

export interface InformacionPartido {
  reglas: Regla[];
  avisos: Aviso[];
  minutosAntes?: number | null;
  ultimoCambio?: string | null;
  /** Hay algo que todavía no he marcado como leído. */
  pendiente: boolean;
  puedeGestionar: boolean;
  puedeAvisar: boolean;
  puedeEditarReglas: boolean;
  /** Los tres siguientes, solo para quien organiza. */
  enterados?: number | null;
  faltan?: string[] | null;
  sinCuenta?: string[] | null;
}

export interface PartidoPendiente {
  convocatoriaId: number;
  titulo: string;
  fechaHora?: string | null;
  avisos: Aviso[];
  reglasNuevas: boolean;
}

// ── Cuentas y caja chica ────────────────────────────────────────────

/** PARTIDO: la cancha. EVENTO: una cena o un paseo. FONDO: recaudación para la caja. CELEBRACION: una fecha especial, que puede no costar nada. */
export type TipoCobro = "PARTIDO" | "EVENTO" | "FONDO" | "CELEBRACION";
export type MotivoCelebracion = "CUMPLEANOS" | "CASAMIENTO" | "GRADUACION" | "OTRO";
export type TipoMovimientoCaja = "INGRESO" | "GASTO";

export interface PersonaCobro {
  /** Ausente si todavía no hay nada anotado de esta persona. */
  aporteId?: number | null;
  usuarioId?: number | null;
  asistenciaId?: number | null;
  nombre: string;
  username?: string | null;
  /** False si pagó y después se bajó del partido. */
  participa: boolean;
  exento: boolean;
  pagado: number;
  debe: number;
}

export interface PagoPersona {
  aporteId?: number | null;
  usuarioId?: number | null;
  asistenciaId?: number | null;
  /** Total que ha puesto. */
  pagado?: number;
  exento?: boolean;
}

export interface Cobro {
  id: number;
  tipo: TipoCobro;
  grupoId: number;
  grupoNombre: string;
  convocatoriaId?: number | null;
  // Solo en las celebraciones.
  motivo?: MotivoCelebracion | null;
  /** El día especial; `fecha` es cuándo se celebra. */
  fechaEspecial?: string | null;
  /** En qué se gasta. */
  concepto?: string | null;
  /** El servidor no le manda este cobro a la persona homenajeada. */
  sorpresa?: boolean | null;
  homenajeadoId?: number | null;
  homenajeadoNombre?: string | null;
  nombre: string;
  /** Día sin hora. */
  fecha?: string | null;
  cancelado: boolean;
  costo: number;
  /** Lo que cuesta la cancha entera si este grupo solo paga una parte. */
  costoTotal?: number | null;
  cuota: number;
  /** False si lo que sobra o falta no va a ninguna caja. */
  cajaChica: boolean;
  /** La cuota sale de repartir el costo: cambia según cuánta gente juegue. */
  seReparte: boolean;
  /** False si el costo de la cancha lo puso el otro grupo. Solo al abrir un cobro concreto. */
  puedeCambiarCosto?: boolean | null;
  aporteCaja: number;
  cerradoEn?: string | null;
  recaudado: number;
  porCobrar: number;
  /** Cuánta gente tiene que pagar y cuánta lo ha hecho del todo. */
  pagan: number;
  alDia: number;
  /** Entre cuánta gente se reparte un partido, según sus plazas. */
  previstas?: number | null;
  puedeGestionar: boolean;
  yo?: PersonaCobro | null;
  /** Solo para quien organiza y al abrir un cobro concreto. */
  personas?: PersonaCobro[] | null;
}

export interface MovimientoCaja {
  /** Ausente si viene de un cobro. */
  id?: number | null;
  cobroId?: number | null;
  cobroTipo?: TipoCobro | null;
  concepto: string;
  fecha: string;
  /** Negativo si salió dinero. */
  monto: number;
  recaudado?: number | null;
  costo?: number | null;
  autorNombre?: string | null;
}

export interface Cuentas {
  grupoId: number;
  grupoNombre: string;
  activas: boolean;
  puedeGestionar: boolean;
  /** False si el grupo solo reparte lo que cuesta cada partido. */
  cajaChica: boolean;
  /** Lo que suele poner cada persona por partido. */
  cuotaPartido?: number | null;
  /** Lo que sigue falta si el grupo no lleva cuentas. */
  saldo?: number;
  reservado?: number;
  porCobrar?: number;
  cobros?: Cobro[];
  movimientos?: MovimientoCaja[];
}

export interface CuentaPartido {
  cobro?: Cobro | null;
  /** Lo que se celebra en este partido. */
  celebraciones?: Cobro[];
  /** Grupos en los que se puede anotar, si aún no tiene cobro. */
  grupos: { id: number; nombre: string; ultimoCosto?: number | null; ultimaCuota?: number | null; cajaChica?: boolean | null }[];
  /** Grupos que llevo y tienen que pagar su parte de la cancha, pero no han dicho cómo recaudan. */
  porConfigurar?: { id: number; nombre: string }[];
  previstas?: number | null;
  /** Lo que cuesta la cancha entera, si ya lo puso el otro grupo. */
  costoTotal?: number | null;
  /** Entre cuántos grupos se divide el costo. */
  partes?: number | null;
  /** Lo que paga cada persona. A quien no es del grupo solo le llega esto. */
  cuota?: number | null;
}

/** Un día especial de alguien de mis grupos. Nunca mi cumpleaños ni una sorpresa para mí. */
export interface FechaEspecial {
  motivo: MotivoCelebracion;
  nombre: string;
  homenajeadoId?: number | null;
  homenajeadoNombre?: string | null;
  /** El día en sí, sin hora; se puede celebrar otro. */
  fecha: string;
  /** Ausente si nadie organiza nada todavía. */
  celebracion?: { id: number; grupoId: number; fecha: string; sorpresa: boolean } | null;
  /** Sin celebración: grupos en los que puedo organizarla. */
  grupos: { id: number; nombre: string }[];
}

export interface FechasEspeciales {
  fechas: FechaEspecial[];
  /** Grupos en los que puedo añadir una. */
  grupos: { id: number; nombre: string }[];
}

/** Partido en el que se puede celebrar una fecha especial. */
export interface PartidoCercano {
  id: number;
  fechaHora: string;
  /** Quiénes pagan, sin contar a quien se celebra. */
  personas: number;
  cuota?: number | null;
}

// ── Votación de horarios ────────────────────────────────────────────

export type EstadoVotacion = "ABIERTA" | "PENDIENTE_DECISION" | "RESUELTA" | "CANCELADA";
export type ModoCierreVotacion = "AUTOMATICO" | "MANUAL";

export interface VotacionOpcion {
  id: number;
  fechaHora: string;
  votos: number;
  /** Nombres de quienes la marcaron (vacío en el enlace público). */
  votantes: string[];
  /** Ya pasó o es demasiado pronto: no se puede votar ni elegir. */
  vencida: boolean;
}

export interface Votacion {
  id: number;
  /** Solo para quien la gestiona. */
  token?: string | null;
  titulo: string;
  deporteId: number;
  deporteNombre: string;
  lugar?: string | null;
  cupoMaximo: number;
  duracionMinutos: number;
  horasLimiteAntes?: number | null;
  grupoId: number;
  grupoNombre: string;
  creadoPorId: number;
  creadoPorNombre: string;
  estado: EstadoVotacion;
  modoCierre: ModoCierreVotacion;
  cierraEn?: string | null;
  fechaCreacion: string;
  fechaCierre?: string | null;
  opciones: VotacionOpcion[];
  ganadoraIds: number[];
  opcionGanadoraId?: number | null;
  convocatoriaId?: number | null;
  totalVotantes: number;
  misOpciones: number[];
  yaVote: boolean;
  puedeGestionar: boolean;
  puedeVotar: boolean;
}
