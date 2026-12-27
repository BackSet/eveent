package com.event.backend.controller;

import com.event.backend.dto.invitacion.*;
import com.event.backend.service.InvitacionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class InvitacionController {

    private final InvitacionService invitacionService;

    /** Genera (o reutiliza) el enlace de invitación de quien llama. */
    @PostMapping("/api/convocatorias/{convocatoriaId}/invitaciones")
    public ResponseEntity<InvitacionResponse> crear(@PathVariable Long convocatoriaId,
                                                    @RequestBody(required = false) CrearInvitacionRequest request) {
        return ResponseEntity.ok(invitacionService.crear(convocatoriaId, request));
    }

    /** Público: datos del partido para la página de invitación. */
    @GetMapping("/api/invitaciones/{token}")
    public ResponseEntity<InvitacionPublicaResponse> ver(@PathVariable String token) {
        return ResponseEntity.ok(invitacionService.ver(token));
    }

    /** Público: apuntarse sin cuenta. */
    @PostMapping("/api/invitaciones/{token}/invitado")
    public ResponseEntity<InvitadoExternoResponse> apuntarInvitado(@PathVariable String token,
                                                                   @Valid @RequestBody InvitadoExternoRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(invitacionService.apuntarInvitado(token, request));
    }

    /** Público: el invitado sin cuenta cancela con el código que recibió al apuntarse. */
    @PostMapping("/api/invitaciones/{token}/invitado/{asistenciaId}/cancelar")
    public ResponseEntity<Void> cancelarInvitado(@PathVariable String token,
                                                 @PathVariable Long asistenciaId,
                                                 @Valid @RequestBody CancelarInvitadoRequest request) {
        invitacionService.cancelarInvitado(token, asistenciaId, request.getCodigo());
        return ResponseEntity.noContent().build();
    }

    /** Con sesión: confirmar asistencia y, opcionalmente, unirse al grupo. */
    @PostMapping("/api/invitaciones/{token}/aceptar")
    public ResponseEntity<AceptarInvitacionResponse> aceptar(@PathVariable String token,
                                                             @RequestBody(required = false) AceptarInvitacionRequest request) {
        return ResponseEntity.ok(invitacionService.aceptar(token, request));
    }

    /** Con sesión: un grupo que organiza quien llama acepta ser el rival. */
    @PostMapping("/api/invitaciones/{token}/reto/{grupoId}")
    public ResponseEntity<Void> aceptarReto(@PathVariable String token, @PathVariable Long grupoId) {
        invitacionService.aceptarReto(token, grupoId);
        return ResponseEntity.noContent().build();
    }
}
