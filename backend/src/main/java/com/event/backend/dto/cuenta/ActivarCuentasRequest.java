package com.event.backend.dto.cuenta;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Data @NoArgsConstructor @AllArgsConstructor
public class ActivarCuentasRequest {
    @NotNull(message = "Indica si el grupo lleva cuentas")
    private Boolean activas;
}
