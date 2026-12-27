package com.event.backend.dto.cuenta;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Data @NoArgsConstructor @AllArgsConstructor
public class PagosRequest {
    @NotEmpty(message = "Faltan los pagos")
    @Size(max = 600, message = "Hay demasiados pagos")
    @Valid
    private List<Pago> pagos;

    /** Quién paga se indica con uno de los tres identificadores. */
    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Pago {
        private Long aporteId;
        private Long usuarioId;
        private Long asistenciaId;
        /** Total que ha puesto, no lo que añade ahora. Null lo deja igual. */
        @PositiveOrZero(message = "El pago no puede ser negativo")
        @Digits(integer = 6, fraction = 2, message = "El pago no es válido")
        private BigDecimal pagado;
        private Boolean exento;
    }
}
