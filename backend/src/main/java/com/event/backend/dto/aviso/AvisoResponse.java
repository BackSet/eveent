package com.event.backend.dto.aviso;

import lombok.*;

import java.time.LocalDateTime;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class AvisoResponse {
    private Long id;
    private String texto;
    private Boolean importante;
    private Boolean automatico;
    private String autorNombre;
    private LocalDateTime fecha;
}
