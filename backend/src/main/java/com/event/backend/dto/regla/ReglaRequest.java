package com.event.backend.dto.regla;

import com.event.backend.model.TipoRegla;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ReglaRequest {
    /** Null en una regla nueva. */
    private Long id;
    @NotNull(message = "Indica de qué tipo es la regla")
    private TipoRegla tipo;
    @Size(max = 200, message = "La regla puede tener como máximo 200 caracteres")
    private String texto;
    @Size(max = 200, message = "El motivo puede tener como máximo 200 caracteres")
    private String motivo;
    @Min(value = 1, message = "Los minutos de antelación deben ser al menos 1")
    @Max(value = 180, message = "Se puede pedir llegar como máximo 180 minutos antes")
    private Integer minutosAntes;
    private Boolean obligatoria;
}
