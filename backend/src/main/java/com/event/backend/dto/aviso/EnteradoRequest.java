package com.event.backend.dto.aviso;

import lombok.*;

import java.time.LocalDateTime;

@Data @NoArgsConstructor @AllArgsConstructor
public class EnteradoRequest {
    /** El {@code ultimoCambio} que la persona tenía en pantalla: lo publicado después sigue sin leer. */
    private LocalDateTime hasta;
}
