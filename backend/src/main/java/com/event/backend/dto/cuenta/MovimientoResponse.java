package com.event.backend.dto.cuenta;

import com.event.backend.model.TipoCobro;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Una línea del historial de la caja: anotada a mano o resultado de un cobro. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class MovimientoResponse {
    /** Null si viene de un cobro. */
    private Long id;
    private Long cobroId;
    private TipoCobro cobroTipo;
    private String concepto;
    private LocalDate fecha;
    /** Negativo si salió dinero de la caja. */
    private BigDecimal monto;
    /** Solo en los cobros: de dónde sale el monto. */
    private BigDecimal recaudado;
    private BigDecimal costo;
    private String autorNombre;
}
