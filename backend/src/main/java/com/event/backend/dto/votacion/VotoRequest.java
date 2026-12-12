package com.event.backend.dto.votacion;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.util.List;

/** Horarios que le sirven a quien vota (vacío = retira su voto). */
@Data
@NoArgsConstructor @AllArgsConstructor
public class VotoRequest {
    @NotNull
    @Size(max = 8)
    private List<@NotNull Long> opcionIds;
}
