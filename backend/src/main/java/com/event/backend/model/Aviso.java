package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.LocalDateTime;

/** Mensaje de quien organiza a la gente de un partido. */
@Entity
@Table(name = "avisos")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class Aviso {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "convocatoria_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Convocatoria convocatoria;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "autor_id")
    private Usuario autor;

    @Column(nullable = false, length = 500)
    private String texto;

    @Column(nullable = false)
    @Builder.Default
    private Boolean importante = false;

    /** Lo creó la aplicación al cambiar la hora o el lugar. */
    @Column(nullable = false)
    @Builder.Default
    private Boolean automatico = false;

    @Column(nullable = false)
    private LocalDateTime fecha;
}
