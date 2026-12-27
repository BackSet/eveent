package com.event.backend.model;

import lombok.*;
import com.fasterxml.jackson.annotation.JsonIgnore;
import java.io.Serializable;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class HorarioDia implements Serializable {
    private String horaApertura;
    private String horaEvento;
    private Integer duracionMinutos;
    /** Días antes del partido en que se abren las confirmaciones; null o 0 = el mismo día. */
    private Integer diasAntes;

    @JsonIgnore
    public int getDiasDeAntelacion() {
        return diasAntes != null ? diasAntes : 0;
    }
}
