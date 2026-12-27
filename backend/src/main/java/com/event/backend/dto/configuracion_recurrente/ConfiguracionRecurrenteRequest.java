package com.event.backend.dto.configuracion_recurrente;

import com.event.backend.model.ModoFormacion;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;
import java.util.List;
import java.util.Map;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ConfiguracionRecurrenteRequest {
    @NotBlank(message = "El titulo es obligatorio")
    private String titulo;
    private String descripcion;
    @NotNull(message = "El deporte es obligatorio")
    private Long deporteId;
    private String lugar;
    private Integer cupoMaximo;
    private String categoria;
    private String rruleExpression;
    private Map<String, HorarioDiaRequest> horariosPorDia;
    private Long grupoDestinoId;
    private ModoFormacion modoFormacion;
    private List<Long> grupoEquipoIds;
    private com.event.backend.model.TipoInvitacion tipoInvitacion;
    private List<Long> invitadoIds;
    private Boolean activo;
    @jakarta.validation.constraints.Min(value = 0, message = "Las horas de cierre no pueden ser negativas")
    @jakarta.validation.constraints.Max(value = 168, message = "El cierre puede ser como máximo una semana antes")
    private Integer horasLimiteAntes;
    private Boolean publicarAutomaticamente;
    /** Reglas de todos los partidos generados; null = no tocarlas. */
    @jakarta.validation.Valid
    private List<com.event.backend.dto.regla.ReglaRequest> reglas;

    @Data @NoArgsConstructor @AllArgsConstructor
    public static class HorarioDiaRequest {
        private String horaApertura;
        private String horaEvento;
        private Integer duracionMinutos;
        /** Días antes del partido en que se abren las confirmaciones; null o 0 = el mismo día. */
        private Integer diasAntes;
    }
}
