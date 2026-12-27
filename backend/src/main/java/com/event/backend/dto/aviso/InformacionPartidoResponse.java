package com.event.backend.dto.aviso;

import com.event.backend.dto.regla.ReglaResponse;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

/** Todo lo que hay que saber antes de ir a un partido, y quién lo ha leído. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class InformacionPartidoResponse {
    private List<ReglaResponse> reglas;
    private List<AvisoResponse> avisos;
    private Integer minutosAntes;
    private LocalDateTime ultimoCambio;
    /** Hay algo que quien consulta no ha marcado como leído. */
    private Boolean pendiente;
    private Boolean puedeGestionar;
    private Boolean puedeAvisar;
    private Boolean puedeEditarReglas;

    // ── Solo para quien organiza ──
    /** Personas con cuenta que van y ya lo leyeron. */
    private Integer enterados;
    private List<String> faltan;
    /** Van sin cuenta: hay que avisarles por fuera. */
    private List<String> sinCuenta;
}
