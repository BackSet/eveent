package com.event.backend.dto.regla;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.util.List;

/** Lista completa: las reglas que no vienen se eliminan. */
@Data @NoArgsConstructor @AllArgsConstructor
public class ReglasRequest {
    @NotNull(message = "Faltan las reglas")
    @Valid
    private List<ReglaRequest> reglas;
}
