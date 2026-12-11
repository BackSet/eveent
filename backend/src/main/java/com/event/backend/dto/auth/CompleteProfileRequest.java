package com.event.backend.dto.auth;

import jakarta.validation.constraints.*;
import lombok.*;

import java.util.List;

@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
public class CompleteProfileRequest {

    @NotBlank(message = "El nombre de usuario es obligatorio")
    @Size(min = 2, max = 50, message = "El nombre de usuario debe tener entre 2 y 50 caracteres")
    @Pattern(regexp = "^[A-Za-z0-9._-]+$", message = "El usuario solo puede tener letras, números, punto, guion y guion bajo")
    private String username;

    @NotNull(message = "El dorsal es obligatorio")
    @Min(value = 1, message = "El dorsal debe estar entre 1 y 99")
    @Max(value = 99, message = "El dorsal debe estar entre 1 y 99")
    private Integer numeroCamiseta;

    private List<Long> posicionIds;
}
