package com.event.backend.dto.celebracion;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Un partido en el que se puede celebrar una fecha especial. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class PartidoCercanoResponse {
    private Long id;
    private LocalDateTime fechaHora;
    /** Entre cuánta gente se reparte el gasto, sin contar a quien se celebra. */
    private Integer personas;
    /** Lo que ya paga cada persona por la cancha. */
    private BigDecimal cuota;
}
