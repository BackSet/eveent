package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Enlace (y QR) para invitar a una convocatoria a alguien con o sin cuenta. */
@Entity
@Table(name = "invitaciones")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class Invitacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String token;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "convocatoria_id", nullable = false)
    private Convocatoria convocatoria;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "creado_por_id", nullable = false)
    private Usuario creadoPor;

    /** Grupo al que se ofrece unirse al aceptar (null si no se ofrece ninguno). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "grupo_id")
    private Grupo grupo;

    /** True si quien creó el enlace gestiona el grupo: la unión es inmediata, sin solicitud. */
    @Column(name = "union_directa", nullable = false)
    @Builder.Default
    private Boolean unionDirecta = false;

    @Column(name = "max_usos")
    private Integer maxUsos;

    @Column(nullable = false)
    @Builder.Default
    private Integer usos = 0;

    @Column(name = "expira_en")
    private LocalDateTime expiraEn;

    @Column(nullable = false)
    @Builder.Default
    private Boolean activo = true;

    @Column(name = "fecha_creacion", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime fechaCreacion = LocalDateTime.now();
}
