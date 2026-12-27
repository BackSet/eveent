package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.LocalDateTime;

/** Hasta cuándo ha leído una persona las reglas y avisos de un partido. */
@Entity
@Table(name = "avisos_lecturas",
        uniqueConstraints = @UniqueConstraint(name = "ux_avisos_lecturas", columnNames = {"convocatoria_id", "usuario_id"}))
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class AvisoLectura {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "convocatoria_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Convocatoria convocatoria;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Usuario usuario;

    @Column(name = "leido_en", nullable = false)
    private LocalDateTime leidoEn;
}
