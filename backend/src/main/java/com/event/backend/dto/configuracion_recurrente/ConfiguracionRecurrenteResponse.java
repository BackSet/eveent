package com.event.backend.dto.configuracion_recurrente;

import com.event.backend.model.ModoFormacion;
import lombok.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ConfiguracionRecurrenteResponse {
    private Long id;
    private String titulo;
    private String descripcion;
    private Long deporteId;
    private String deporteNombre;
    private String lugar;
    private Integer cupoMaximo;
    private String categoria;
    private String rruleExpression;
    private Map<String, HorarioDiaResponse> horariosPorDia;
    private Long grupoDestinoId;
    private String grupoDestinoNombre;
    private ModoFormacion modoFormacion;
    private List<Long> grupoEquipoIds;
    private com.event.backend.model.TipoInvitacion tipoInvitacion;
    private List<com.event.backend.dto.reto.RetoResponse.Opcion> invitados;
    /** Los grupos participantes con su nombre, en el mismo orden. */
    private List<com.event.backend.dto.reto.RetoResponse.Opcion> gruposEquipo;
    private Boolean activo;
    private Integer horasLimiteAntes;
    private Boolean publicarAutomaticamente;
    private Long creadoPorId;
    private LocalDateTime fechaCreacion;
    /** Solo al consultar o guardar una en concreto. */
    private List<com.event.backend.dto.regla.ReglaResponse> reglas;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class HorarioDiaResponse {
        private String horaApertura;
        private String horaEvento;
        private Integer duracionMinutos;
        /** Días antes del partido en que se abren las confirmaciones; null o 0 = el mismo día. */
        private Integer diasAntes;
    }
}
