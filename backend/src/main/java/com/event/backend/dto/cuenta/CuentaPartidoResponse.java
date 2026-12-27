package com.event.backend.dto.cuenta;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

/** El cobro de un partido o, si aún no tiene, los grupos en los que se puede anotar. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CuentaPartidoResponse {
    /** Null también si es de un grupo ajeno: entonces solo se sabe la cuota. */
    private CobroResponse cobro;
    private BigDecimal cuota;
    /** Lo que se celebra en este partido. A nadie le llegan sus sorpresas. */
    private List<CobroResponse> celebraciones;
    private List<Opcion> grupos;
    /** Lo que cuesta la cancha entera, si ya lo puso el otro grupo. */
    private BigDecimal costoTotal;
    /** Entre cuántos grupos se divide ese costo. */
    private Integer partes;
    /** Grupos que lleva quien consulta y tienen que pagar su parte, pero no han dicho cómo recaudan. */
    private List<Opcion> porConfigurar;
    /** Entre cuánta gente se reparte el costo, según las plazas del partido. */
    private Integer previstas;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Opcion {
        private Long id;
        private String nombre;
        /** Los del último partido anotado, para no volver a escribirlos. */
        private BigDecimal ultimoCosto;
        private BigDecimal ultimaCuota;
        private Boolean cajaChica;
    }
}
