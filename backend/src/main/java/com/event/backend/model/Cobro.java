package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Dinero que un grupo junta entre varias personas para un partido, un evento o su caja. */
@Entity
@Table(name = "cobros")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class Cobro {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "grupo_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Grupo grupo;

    /** El partido que se cobra o en el que se celebra una fecha especial; null si se eliminó. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "convocatoria_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Convocatoria convocatoria;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoCobro tipo;

    // Lo que sigue, hasta el nombre, solo se usa en las celebraciones.

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private MotivoCelebracion motivo;

    /** El día del cumpleaños, la boda… {@code fecha} es cuándo se celebra. */
    @Column(name = "fecha_especial")
    private LocalDate fechaEspecial;

    /** En qué se gasta el dinero, escrito por quien organiza. */
    @Column(length = 150)
    private String concepto;

    /** True si hay que escondérselo a la persona homenajeada. */
    @Column(nullable = false, columnDefinition = "BOOLEAN DEFAULT FALSE")
    @Builder.Default
    private Boolean sorpresa = false;

    /** A quién se celebra; null si no es nadie del grupo. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "homenajeado_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Usuario homenajeado;

    @Column(nullable = false, length = 150)
    private String nombre;

    private LocalDate fecha;

    @Column(nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal costo = BigDecimal.ZERO;

    /** Lo que cuesta la cancha entera en un partido entre grupos; {@code costo} es la parte de este. */
    @Column(name = "costo_total", precision = 10, scale = 2)
    private BigDecimal costoTotal;

    /** Si lo que sobra o falta va a la caja. Se copia del grupo para no reescribir las cuentas pasadas. */
    @Column(name = "caja_chica", nullable = false, columnDefinition = "BOOLEAN DEFAULT TRUE")
    @Builder.Default
    private Boolean cajaChica = true;

    /** Lo que pone cada persona. En una recaudación, 0 significa que cada quien decide. */
    @Column(nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal cuota = BigDecimal.ZERO;

    /** Parte del costo de un evento que se piensa pagar con la caja; queda reservada hasta cerrarlo. */
    @Column(name = "aporte_caja", nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal aporteCaja = BigDecimal.ZERO;

    /** Al cerrar, lo recaudado menos el costo pasa a contar en la caja. */
    @Column(name = "cerrado_en")
    private LocalDateTime cerradoEn;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "creado_por_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Usuario creadoPor;

    @Column(name = "fecha_creacion", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime fechaCreacion = LocalDateTime.now();

    public boolean isCerrado() {
        return cerradoEn != null;
    }

    public boolean isCelebracion() {
        return tipo == TipoCobro.CELEBRACION;
    }

    /** True si paga quien va al partido; si no, la lista de personas es fija. */
    public boolean isPagaQuienVa() {
        return tipo == TipoCobro.PARTIDO || convocatoria != null;
    }

    /** True si nadie fija la cuota: sale de repartir el costo entre quienes juegan, hasta cerrar las cuentas. */
    public boolean isSeReparte() {
        return tipo == TipoCobro.PARTIDO && !cajaChica && !isCerrado() && convocatoria != null;
    }

    public boolean esPara(Long usuarioId) {
        return homenajeado != null && homenajeado.getId().equals(usuarioId);
    }

    public boolean esSorpresaPara(Long usuarioId) {
        return sorpresa && esPara(usuarioId);
    }

    /** Cuándo se paga o se celebra: el día del partido, aunque lo hayan movido. */
    public LocalDate getDia() {
        return convocatoria != null ? convocatoria.getFechaHora().toLocalDate() : fecha;
    }
}
