package com.event.backend.model;

/**
 * Define quién puede ver y confirmar asistencia en una convocatoria.
 */
public enum TipoInvitacion {
    /** Pública: entra cualquiera. Si juega un grupo, su gente tiene prioridad. */
    ABIERTA,
    /** Privada con grupo: solo su gente, o la de los dos grupos si juegan uno contra otro. */
    GRUPO,
    /** Privada sin grupo: solo quien reciba invitación, por enlace o elegido a mano. */
    MANUAL
}
