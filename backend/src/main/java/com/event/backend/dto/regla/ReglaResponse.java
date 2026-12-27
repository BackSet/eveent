package com.event.backend.dto.regla;

import com.event.backend.model.TipoRegla;
import lombok.*;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ReglaResponse {
    public enum Origen { PARTIDO, FIJO, GRUPO }

    private Long id;
    private TipoRegla tipo;
    private String texto;
    private String motivo;
    private Integer minutosAntes;
    private Boolean obligatoria;
    private Origen origen;
    /** Nombre del grupo cuando la regla viene de él. */
    private String grupoNombre;
}
