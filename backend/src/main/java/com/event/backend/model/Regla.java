package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.LocalDateTime;

/**
 * Regla de un partido, de un partido fijo o de un grupo (solo uno de los tres está informado).
 * Cada partido aplica las suyas y hereda las de su partido fijo y su grupo.
 */
@Entity
@Table(name = "reglas")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class Regla {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "convocatoria_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Convocatoria convocatoria;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "configuracion_recurrente_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private ConfiguracionRecurrente configuracionRecurrente;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "grupo_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Grupo grupo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoRegla tipo;

    /** Vacío en LLEGADA: el texto sale de los minutos. */
    @Column(length = 200)
    private String texto;

    /** Por qué: «El dueño reservó y no puede esperar». */
    @Column(length = 200)
    private String motivo;

    @Column(name = "minutos_antes")
    private Integer minutosAntes;

    /** Quien no la cumple no juega. */
    @Column(nullable = false)
    @Builder.Default
    private Boolean obligatoria = false;

    @Column(nullable = false)
    @Builder.Default
    private Integer orden = 0;

    /** Quien la escribió o la cambió por última vez: no tiene que confirmar que la ha leído. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "autor_id")
    private Usuario autor;

    /** Último cambio de contenido: quien ya la había leído tiene que volver a verla. */
    @Column(name = "fecha_actualizacion", nullable = false)
    private LocalDateTime fechaActualizacion;
}
