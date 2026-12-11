package com.event.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
public class LoginRequest {

    /** Correo o nombre de usuario. */
    @NotBlank(message = "Ingresa tu correo o usuario")
    @Size(max = 150)
    private String email;

    @NotBlank(message = "Ingresa tu contraseña")
    @Size(max = 100)
    private String password;
}
