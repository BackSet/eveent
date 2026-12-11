package com.event.backend.dto.invitacion;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.*;

@Data @NoArgsConstructor @AllArgsConstructor
public class InvitadoExternoRequest {
    @NotBlank(message = "Escribe tu nombre")
    @Size(min = 2, max = 80, message = "El nombre debe tener entre 2 y 80 caracteres")
    private String nombre;

    @NotBlank(message = "Escribe un teléfono de contacto")
    @Pattern(regexp = "^[+0-9 ()-]{6,20}$", message = "Escribe un teléfono válido (solo números, espacios, +, - y paréntesis)")
    private String telefono;
}
