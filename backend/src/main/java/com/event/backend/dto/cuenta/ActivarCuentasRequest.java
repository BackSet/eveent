package com.event.backend.dto.cuenta;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.*;

import java.math.BigDecimal;

@Data @NoArgsConstructor @AllArgsConstructor
public class ActivarCuentasRequest {
    @NotNull(message = "Indica si el grupo lleva cuentas")
    private Boolean activas;
    /** Null la deja como está. */
    private Boolean cajaChica;
    /** Lo que suele poner cada persona por partido. Solo cuenta si se envía {@code cajaChica}. */
    @PositiveOrZero(message = "El aporte no puede ser negativo")
    @Digits(integer = 6, fraction = 2, message = "El aporte no es válido")
    private BigDecimal cuotaPartido;
}
