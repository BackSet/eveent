package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.LocalDateTime;

/** Invitación a un grupo para ser el rival de un partido. Al aceptarla el grupo recibe su equipo. */
@Entity
@Table(name = "retos_grupo", uniqueConstraints = @UniqueConstraint(name = "ux_retos_grupo", columnNames = {"convocatoria_id", "grupo_id"}))
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class RetoGrupo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "convocatoria_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Convocatoria convocatoria;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "grupo_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Grupo grupo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private EstadoReto estado = EstadoReto.PENDIENTE;

    @Column(name = "fecha_creacion", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime fechaCreacion = LocalDateTime.now();

    @Column(name = "fecha_respuesta")
    private LocalDateTime fechaRespuesta;
}
