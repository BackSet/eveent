package com.event.backend.dto.convocatoria;

import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.EstadoConvocatoria;
import com.event.backend.model.ModoFormacion;
import com.event.backend.model.TipoInvitacion;
import lombok.*;
import java.time.LocalDateTime;
import java.util.List;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ConvocatoriaResponse {
    private Long id;
    private String titulo;
    private String descripcion;
    private Long deporteId;
    private String deporteNombre;
    private LocalDateTime fechaHora;
    private LocalDateTime fechaHoraFin;
    private Integer duracionEstimadaMinutos;
    private String lugar;
    private Long creadoPorId;
    private String creadoPorNombre;
    private EstadoConvocatoria estado;
    private LocalDateTime fechaCreacion;
    private Integer cupoMaximo;
    private String categoria;
    private LocalDateTime fechaAperturaInscripcion;
    private LocalDateTime fechaLimiteInscripcion;
    private String manejoExcedente;
    private Long configuracionRecurrenteId;
    private Boolean deporteEsPorEquipos;
    private TipoInvitacion tipoInvitacion;
    private ModoFormacion modoFormacion;
    private Long grupoId;
    private String grupoNombre;
    private List<ConvocatoriaGrupoEquipoResponse> gruposEquipo;
    /** En un partido entre grupos, true mientras falte el segundo. */
    private Boolean faltaRival;
    /** Grupos a los que se pidió jugar y no han contestado. Solo al ver un partido. */
    private List<com.event.backend.dto.reto.RetoResponse.Opcion> rivalesPendientes;
    private Boolean puedeVer;
    private Boolean puedeInscribirse;
    /** Lo organiza o tiene permiso para cambiarlo. */
    private Boolean puedeGestionar;
    /** True si ya pasó la fecha límite para confirmar asistencia. */
    private Boolean inscripcionCerrada;
    /** true si es BORRADOR y la fecha/hora del evento ya no es publicable */
    private Boolean fechaEventoPasada;
    /** true si el borrador puede publicarse (abrir) en este momento */
    private Boolean puedePublicarse;
    /** Cuántas personas (con o sin cuenta) han dicho que van. */
    private Long confirmados;
    /** Respuesta de quien consulta; null si todavía no tiene registro de asistencia. */
    private EstadoAsistencia miEstado;
    private Long miAsistenciaId;
    /** Cuántos minutos antes hay que llegar, según las reglas; null si no se pide. */
    private Integer minutosAntes;
}
