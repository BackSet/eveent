package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Lo que una persona, con cuenta o sin ella, ha puesto en un cobro. */
@Entity
@Table(name = "aportes", uniqueConstraints = {
        @UniqueConstraint(name = "ux_aportes_usuario", columnNames = {"cobro_id", "usuario_id"}),
        @UniqueConstraint(name = "ux_aportes_asistencia", columnNames = {"cobro_id", "asistencia_id"})})
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class Aporte {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "cobro_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Cobro cobro;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Usuario usuario;

    /** Invitado sin cuenta de un partido. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "asistencia_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Asistencia asistencia;

    /** Se guarda para que el pago conserve el nombre si el invitado se quita del partido. */
    @Column(nullable = false, length = 120)
    private String nombre;

    @Column(nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal pagado = BigDecimal.ZERO;

    /** Participa, pero no tiene que pagar. */
    @Column(nullable = false)
    @Builder.Default
    private Boolean exento = false;

    @Column(name = "fecha_pago")
    private LocalDateTime fechaPago;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "registrado_por_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Usuario registradoPor;
}
