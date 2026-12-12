package com.event.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;

/**
 * Quien vota en una votación de horarios: un usuario con cuenta, o alguien sin cuenta que llegó por el
 * enlace (se identifica por el hash de un token guardado en su navegador).
 */
@Entity
@Table(name = "votacion_votantes",
        uniqueConstraints = {
                @UniqueConstraint(name = "ux_votacion_votantes_usuario", columnNames = {"votacion_id", "usuario_id"}),
                @UniqueConstraint(name = "ux_votacion_votantes_token", columnNames = {"votacion_id", "token_hash"})
        })
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class VotacionVotante {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "votacion_id", nullable = false)
    private VotacionHorario votacion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id")
    private Usuario usuario;

    @Column(name = "nombre_externo", length = 100)
    private String nombreExterno;

    /** SHA-256 del token del navegador de un votante sin cuenta. */
    @Column(name = "token_hash", length = 64)
    private String tokenHash;

    /** Horarios que le sirven (voto múltiple). */
    @ManyToMany
    @JoinTable(name = "votacion_votos",
            joinColumns = @JoinColumn(name = "votante_id"),
            inverseJoinColumns = @JoinColumn(name = "opcion_id"))
    @Builder.Default
    private Set<VotacionOpcion> opciones = new HashSet<>();

    /** Momento del último voto: ordena a quién se confirma primero si hay cupo. */
    @Column(name = "fecha_voto", nullable = false)
    @Builder.Default
    private LocalDateTime fechaVoto = LocalDateTime.now();

    public String nombreVisible() {
        return usuario != null ? usuario.getNombre() : nombreExterno;
    }
}
