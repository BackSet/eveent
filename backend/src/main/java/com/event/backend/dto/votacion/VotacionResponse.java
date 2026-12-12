package com.event.backend.dto.votacion;

import com.event.backend.model.EstadoVotacion;
import com.event.backend.model.ModoCierreVotacion;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor @AllArgsConstructor
public class VotacionResponse {
    private Long id;
    /** Solo para quien gestiona la votación: el token del enlace público. */
    private String token;
    private String titulo;
    private Long deporteId;
    private String deporteNombre;
    private String lugar;
    private Integer cupoMaximo;
    private Integer duracionMinutos;
    private Integer horasLimiteAntes;
    private Long grupoId;
    private String grupoNombre;
    private Long creadoPorId;
    private String creadoPorNombre;
    private EstadoVotacion estado;
    private ModoCierreVotacion modoCierre;
    private LocalDateTime cierraEn;
    private LocalDateTime fechaCreacion;
    private LocalDateTime fechaCierre;
    private List<Opcion> opciones;
    /** Opciones con más votos (más de una si hay empate). */
    private List<Long> ganadoraIds;
    private Long opcionGanadoraId;
    private Long convocatoriaId;
    private Integer totalVotantes;
    /** Opciones que marcó quien consulta. */
    private List<Long> misOpciones;
    private Boolean yaVote;
    private Boolean puedeGestionar;
    private Boolean puedeVotar;

    @Data
    @Builder
    @NoArgsConstructor @AllArgsConstructor
    public static class Opcion {
        private Long id;
        private LocalDateTime fechaHora;
        private Integer votos;
        /** Nombres de quienes la marcaron (vacío en el enlace público). */
        private List<String> votantes;
        /** El horario ya pasó o está demasiado cerca: no se puede votar ni elegir. */
        private Boolean vencida;
    }
}
