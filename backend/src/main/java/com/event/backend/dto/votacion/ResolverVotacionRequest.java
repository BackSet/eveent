package com.event.backend.dto.votacion;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Data
@NoArgsConstructor @AllArgsConstructor
public class ResolverVotacionRequest {
    @NotNull(message = "Elige el horario")
    private Long opcionId;
}
