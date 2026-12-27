package com.event.backend.dto.aviso;

import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

/** Partido al que voy con reglas o avisos que todavía no he leído. */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class PartidoPendienteResponse {
    private Long convocatoriaId;
    private String titulo;
    private LocalDateTime fechaHora;
    private List<AvisoResponse> avisos;
    private Boolean reglasNuevas;
}
