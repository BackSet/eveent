package com.event.backend.dto.votacion;

import com.event.backend.model.ModoCierreVotacion;
import jakarta.validation.constraints.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor @AllArgsConstructor
public class VotacionRequest {

    @Size(max = 150, message = "El título no puede superar los 150 caracteres")
    private String titulo;

    @NotNull(message = "El deporte es obligatorio")
    private Long deporteId;

    @NotNull(message = "Elige el grupo que votará")
    private Long grupoId;

    @Size(max = 200, message = "El lugar no puede superar los 200 caracteres")
    private String lugar;

    @Min(value = 0, message = "El cupo no puede ser negativo")
    @Max(value = 99, message = "El cupo no puede superar 99")
    private Integer cupoMaximo;

    @Min(value = 15, message = "La duración mínima es de 15 minutos")
    @Max(value = 600, message = "La duración máxima es de 10 horas")
    private Integer duracionMinutos;

    @Min(value = 1, message = "La fecha límite debe ser de al menos 1 hora antes")
    @Max(value = 72, message = "La fecha límite no puede superar 72 horas antes")
    private Integer horasLimiteAntes;

    @NotNull(message = "Propón al menos dos horarios")
    @Size(min = 2, max = 8, message = "Propón entre 2 y 8 horarios")
    private List<@NotNull LocalDateTime> horarios;

    @NotNull(message = "Elige qué pasa al cerrar la votación")
    private ModoCierreVotacion modoCierre;

    private LocalDateTime cierraEn;
}
