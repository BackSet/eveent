package com.event.backend.dto.votacion;

import jakarta.validation.constraints.*;
import lombok.*;

import java.util.List;

/** Voto por enlace de alguien sin cuenta; {@code votanteToken} se guarda en su navegador para editar el voto. */
@Data
@NoArgsConstructor @AllArgsConstructor
public class VotoPublicoRequest {

    @NotBlank(message = "Escribe tu nombre")
    @Size(min = 2, max = 100, message = "El nombre debe tener entre 2 y 100 caracteres")
    private String nombre;

    @NotBlank
    @Size(min = 16, max = 100)
    private String votanteToken;

    @NotNull
    @Size(max = 8)
    private List<@NotNull Long> opcionIds;
}
