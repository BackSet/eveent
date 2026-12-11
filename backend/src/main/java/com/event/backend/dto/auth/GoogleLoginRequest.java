package com.event.backend.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
public class GoogleLoginRequest {

    /** ID token (JWT) entregado por Google Identity Services en el campo "credential". */
    @NotBlank(message = "Falta el token de Google")
    @Size(max = 4096)
    private String credential;
}
