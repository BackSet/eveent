package com.event.backend.dto.cuenta;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.*;

import java.math.BigDecimal;

@Data @NoArgsConstructor @AllArgsConstructor
public class CerrarCobroRequest {
    /** Lo que costó al final; null si fue lo previsto. */
    @PositiveOrZero(message = "El costo no puede ser negativo")
    @Digits(integer = 6, fraction = 2, message = "El costo no es válido")
    private BigDecimal costo;
}
