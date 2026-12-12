package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Un horario propuesto dentro de una votación. */
@Entity
@Table(name = "votacion_opciones",
        uniqueConstraints = @UniqueConstraint(name = "ux_votacion_opciones_fecha", columnNames = {"votacion_id", "fecha_hora"}))
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class VotacionOpcion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "votacion_id", nullable = false)
    private VotacionHorario votacion;

    @Column(name = "fecha_hora", nullable = false)
    private LocalDateTime fechaHora;
}
