package com.event.backend.dto.cuenta;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

/** El cobro de un partido o, si aún no tiene, los grupos en los que se puede anotar. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CuentaPartidoResponse {
    private CobroResponse cobro;
    /** Pasteles que se pagan en este partido. A quien cumple años no le llega el suyo. */
    private List<CobroResponse> festejos;
    private List<Opcion> grupos;
    /** Entre cuánta gente se reparte el costo, según las plazas del partido. */
    private Integer previstas;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Opcion {
        private Long id;
        private String nombre;
        /** Los del último partido anotado, para no volver a escribirlos. */
        private BigDecimal ultimoCosto;
        private BigDecimal ultimaCuota;
    }
}
