package com.event.backend.dto.cuenta;

import com.event.backend.model.TipoMovimientoCaja;
import jakarta.validation.constraints.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data @NoArgsConstructor @AllArgsConstructor
public class MovimientoRequest {
    @NotNull(message = "Indica si es una entrada o un gasto")
    private TipoMovimientoCaja tipo;
    @NotNull(message = "Indica cuánto dinero es")
    @Positive(message = "El monto debe ser mayor que cero")
    @Digits(integer = 6, fraction = 2, message = "El monto no es válido")
    private BigDecimal monto;
    @NotBlank(message = "Indica de qué es el dinero")
    @Size(max = 150, message = "El concepto puede tener como máximo 150 caracteres")
    private String concepto;
    /** Null = hoy. */
    private LocalDate fecha;
}
