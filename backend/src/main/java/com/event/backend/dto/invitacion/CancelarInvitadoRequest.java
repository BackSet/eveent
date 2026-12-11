package com.event.backend.dto.invitacion;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Data @NoArgsConstructor @AllArgsConstructor
public class CancelarInvitadoRequest {
    @NotBlank
    private String codigo;
}
