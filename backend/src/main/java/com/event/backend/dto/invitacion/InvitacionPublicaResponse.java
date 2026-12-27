package com.event.backend.dto.invitacion;

import lombok.*;

import java.time.LocalDateTime;

/** Lo que ve cualquiera que abre el enlace (sin datos personales de otros jugadores). */
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class InvitacionPublicaResponse {
    public enum Estado { VALIDA, COMPLETA, CERRADA, CADUCADA, CANCELADA, NO_PUBLICADA, INACTIVA }

    private String token;
    private Estado estado;
    private Long convocatoriaId;
    private String titulo;
    private String descripcion;
    private String deporteNombre;
    private LocalDateTime fechaHora;
    private Integer duracionMinutos;
    private String lugar;
    private Integer cupoMaximo;
    private Long confirmados;
    /** True si al estar completa se entra en lista de espera. */
    private Boolean listaEspera;
    private LocalDateTime fechaLimiteInscripcion;
    private String invitadoPorNombre;
    private Integer minutosAntes;
    /** Lo que paga cada persona, si hay que pagar. */
    private java.math.BigDecimal cuota;
    private java.util.List<com.event.backend.dto.regla.ReglaResponse> reglas;
    private java.util.List<com.event.backend.dto.aviso.AvisoResponse> avisos;
    private Long grupoId;
    private String grupoNombre;
    private Boolean unionDirecta;
    /** False en convocatorias por grupos: hace falta cuenta. */
    private Boolean permiteSinRegistro;
    /** Grupos que ya juegan, si es un partido entre grupos. */
    private java.util.List<String> gruposEquipo;
    /** True si con este enlace un grupo puede aceptar ser el rival. */
    private Boolean buscaRival;
    /** Con sesión: los grupos con los que quien abre el enlace puede aceptar. */
    private java.util.List<com.event.backend.dto.reto.RetoResponse.Opcion> puedoAceptarCon;
    /** Solo con sesión iniciada. */
    private Boolean yaConfirmado;
    private Boolean yaMiembroGrupo;
}
