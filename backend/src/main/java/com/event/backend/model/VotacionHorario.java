package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Votación de horarios para un partido: el organizador propone varios horarios, los miembros del grupo
 * (o quien reciba el enlace) marcan los que les sirven y al cerrar se crea la convocatoria.
 */
@Entity
@Table(name = "votaciones_horario")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class VotacionHorario {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Token del enlace público para votar sin cuenta. */
    @Column(nullable = false, unique = true, length = 64)
    private String token;

    @Column(nullable = false, length = 150)
    private String titulo;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "deporte_id", nullable = false)
    private Deporte deporte;

    @Column(length = 200)
    private String lugar;

    @Column(name = "cupo_maximo", nullable = false)
    @Builder.Default
    private Integer cupoMaximo = 0;

    @Column(name = "duracion_minutos", nullable = false)
    @Builder.Default
    private Integer duracionMinutos = 90;

    /** Horas antes del partido en que se cierran las confirmaciones (null = sin límite). */
    @Column(name = "horas_limite_antes")
    private Integer horasLimiteAntes;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "grupo_id", nullable = false)
    private Grupo grupo;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "creado_por_id", nullable = false)
    private Usuario creadoPor;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private EstadoVotacion estado = EstadoVotacion.ABIERTA;

    @Enumerated(EnumType.STRING)
    @Column(name = "modo_cierre", nullable = false, length = 20)
    @Builder.Default
    private ModoCierreVotacion modoCierre = ModoCierreVotacion.AUTOMATICO;

    /** Cuándo se cierra sola la votación (obligatorio en modo automático). */
    @Column(name = "cierra_en")
    private LocalDateTime cierraEn;

    @OneToMany(mappedBy = "votacion", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("fechaHora ASC")
    @Builder.Default
    private List<VotacionOpcion> opciones = new ArrayList<>();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "opcion_ganadora_id")
    private VotacionOpcion opcionGanadora;

    /** Convocatoria creada al resolver la votación. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "convocatoria_id")
    private Convocatoria convocatoria;

    @Column(name = "fecha_creacion", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime fechaCreacion = LocalDateTime.now();

    @Column(name = "fecha_cierre")
    private LocalDateTime fechaCierre;
}
