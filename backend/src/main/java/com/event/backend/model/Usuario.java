package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "usuarios")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class Usuario {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String nombre;

    @Column(nullable = false, unique = true, length = 150)
    private String email;

    /** Null para cuentas creadas solo con Google. */
    @Column(name = "password_hash")
    private String passwordHash;

    /** Identificador estable ("sub") de la cuenta de Google vinculada. */
    @Column(name = "google_sub", unique = true)
    private String googleSub;

    /** False cuando la cuenta se creó con Google y falta elegir usuario/dorsal. */
    @Column(name = "perfil_completo", nullable = false,
            columnDefinition = "boolean not null default true")
    @Builder.Default
    private Boolean perfilCompleto = true;

    @Column(unique = true, length = 100)
    private String username;

    @Column(name = "numero_camiseta")
    private Integer numeroCamiseta;

    /** Mes y día, "MM-dd". Sin año: nadie tiene por qué saber la edad. */
    @Column(length = 5)
    private String cumpleanos;

    @Column(nullable = false)
    @Builder.Default
    private Boolean activo = true;

    @Column(nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime fechaCreacion = LocalDateTime.now();

    private LocalDateTime fechaActualizacion;

    @Column(name = "fecha_fin_suspension")
    private LocalDateTime fechaFinSuspension;

    @Column(name = "motivo_suspension", length = 500)
    private String motivoSuspension;

    @Enumerated(EnumType.STRING)
    @Column(name = "auto_aceptacion_modo", nullable = false, length = 30,
            columnDefinition = "varchar(30) not null default 'OFF'")
    @Builder.Default
    private AutoAceptacionModo autoAceptacionModo = AutoAceptacionModo.OFF;

    @Column(name = "auto_aceptacion_referencia")
    private LocalDateTime autoAceptacionReferencia;

    @Column(name = "auto_aceptacion_actualizado_en")
    private LocalDateTime autoAceptacionActualizadoEn;
}
