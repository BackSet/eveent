package com.event.backend.dto.aviso;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class AvisoRequest {
    @NotBlank(message = "Escribe el aviso")
    @Size(max = 500, message = "El aviso puede tener como máximo 500 caracteres")
    private String texto;
    private Boolean importante;
}
