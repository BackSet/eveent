package com.event.backend.service;

import com.event.backend.dto.invitacion.*;
import com.event.backend.dto.invitacion.InvitacionPublicaResponse.Estado;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.*;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.repository.InvitacionRepository;
import com.event.backend.security.SecurityService;
import com.event.backend.security.UserDetailsImpl;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;

/**
 * Invitaciones por enlace/QR: quien organiza (o un jugador confirmado con permiso para invitar externos)
 * genera un enlace; quien lo abre puede apuntarse sin cuenta (nombre y teléfono) o con su cuenta, y en ese
 * caso unirse al grupo (directo si el enlace es del organizador, por solicitud si es de un jugador).
 */
@Service
@RequiredArgsConstructor
@Transactional
public class InvitacionService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder TOKEN_ENCODER = Base64.getUrlEncoder().withoutPadding();

    private final InvitacionRepository invitacionRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final GrupoRepository grupoRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final AsistenciaService asistenciaService;
    private final GrupoService grupoService;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final SecurityService securityService;
    private final ReglaService reglaService;
    private final AvisoService avisoService;
    private final CobroPartidoService cobroPartidoService;
    private final RetoService retoService;
    private final CupoService cupoService;

    // ── Crear enlace ────────────────────────────────────────────────────

    public InvitacionResponse crear(Long convocatoriaId, CrearInvitacionRequest request) {
        Convocatoria convocatoria = convocatoriaRepository.findById(convocatoriaId)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + convocatoriaId));
        Usuario creador = securityService.getCurrentUser();
        Long userId = creador.getId();

        boolean gestiona = convocatoriaAccessService.canManageAttendance(convocatoria, userId);
        if (!gestiona) {
            if (!securityService.hasAuthority("invitar_externos")) {
                throw new ForbiddenException("No tienes permiso para invitar a otras personas.");
            }
            boolean confirmado = asistenciaRepository.findByConvocatoriaIdAndUsuarioId(convocatoriaId, userId)
                    .map(a -> a.getEstado() == EstadoAsistencia.ASISTIRE)
                    .orElse(false);
            if (!confirmado) {
                throw new ForbiddenException("Confirma tu asistencia para poder invitar a otras personas.");
            }
        }
        EstadoConvocatoria estado = convocatoria.getEstado();
        if (estado == EstadoConvocatoria.CANCELADA || estado == EstadoConvocatoria.FINALIZADA
                || estado == EstadoConvocatoria.EN_PROGRESO) {
            throw new BusinessException("Ya no se puede invitar a esta convocatoria.");
        }

        Grupo grupo = resolverGrupo(convocatoria, request != null ? request.getGrupoId() : null, gestiona);
        boolean unionDirecta = grupo != null
                && (grupoService.puedeGestionarMiembros(grupo) || convocatoriaAccessService.isOwnerOrSuperAdmin(convocatoria, userId));

        Invitacion invitacion = invitacionRepository
                .findFirstByConvocatoriaIdAndCreadoPorIdAndActivoTrueOrderByIdDesc(convocatoriaId, userId)
                .filter(i -> sameGrupo(i.getGrupo(), grupo))
                .orElse(null);
        if (invitacion == null) {
            invitacion = Invitacion.builder()
                    .token(nuevoToken(32))
                    .convocatoria(convocatoria)
                    .creadoPor(creador)
                    .grupo(grupo)
                    .unionDirecta(unionDirecta)
                    .build();
        }
        invitacion.setUnionDirecta(unionDirecta);
        invitacion.setExpiraEn(convocatoria.getFechaHora());
        invitacion = invitacionRepository.save(invitacion);
        return toResponse(invitacion);
    }

    private Grupo resolverGrupo(Convocatoria convocatoria, Long grupoIdSolicitado, boolean gestiona) {
        if (convocatoria.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO) {
            return null; // Varios grupos participantes: no se ofrece uno concreto.
        }
        if (grupoIdSolicitado != null && gestiona) {
            Grupo grupo = grupoRepository.findById(grupoIdSolicitado)
                    .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoIdSolicitado));
            if (!grupoService.puedeGestionarMiembros(grupo)) {
                throw new ForbiddenException("Solo puedes ofrecer grupos que gestionas.");
            }
            return grupo;
        }
        // A un partido público entra cualquiera: unirse al grupo solo se ofrece si quien organiza lo pide.
        return convocatoria.getTipoInvitacion() == TipoInvitacion.ABIERTA ? null : convocatoria.getGrupo();
    }

    private static boolean sameGrupo(Grupo a, Grupo b) {
        if (a == null || b == null) return a == b;
        return a.getId().equals(b.getId());
    }

    // ── Página pública ──────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public InvitacionPublicaResponse ver(String token) {
        Invitacion invitacion = cargar(token);
        Convocatoria c = invitacion.getConvocatoria();
        long confirmados = asistenciaRepository.countByConvocatoriaIdAndEstado(c.getId(), EstadoAsistencia.ASISTIRE);
        Grupo grupo = invitacion.getGrupo();
        List<Regla> reglas = reglaService.aplicables(c);
        boolean buscaRival = retoService.enlaceBuscaRival(invitacion);

        InvitacionPublicaResponse.InvitacionPublicaResponseBuilder builder = InvitacionPublicaResponse.builder()
                .token(invitacion.getToken())
                .estado(estado(invitacion, confirmados))
                .convocatoriaId(c.getId())
                .titulo(c.getTitulo())
                .descripcion(c.getDescripcion())
                .deporteNombre(c.getDeporte() != null ? c.getDeporte().getNombre() : null)
                .fechaHora(c.getFechaHora())
                .duracionMinutos(c.getDuracionEstimadaMinutos())
                .lugar(c.getLugar())
                .cupoMaximo(cupoService.plazasTotales(c))
                .confirmados(confirmados)
                .listaEspera("LISTA_ESPERA".equals(c.getManejoExcedente()))
                .fechaLimiteInscripcion(c.getFechaLimiteInscripcion())
                .invitadoPorNombre(invitacion.getCreadoPor().getNombre())
                .cuota(cobroPartidoService.cuotaDePartido(c, grupoDeQuienMira(c, invitacion, buscaRival)))
                .minutosAntes(AvisoService.minutosAntes(reglas))
                .reglas(ReglaService.toResponses(reglas))
                .avisos(avisoService.avisosDe(c.getId()))
                .grupoId(grupo != null ? grupo.getId() : null)
                .grupoNombre(grupo != null ? grupo.getNombre() : null)
                .unionDirecta(Boolean.TRUE.equals(invitacion.getUnionDirecta()))
                .permiteSinRegistro(c.getModoFormacion() != ModoFormacion.EQUIPOS_POR_GRUPO);

        Long userId = usuarioActualOpcional();
        builder.buscaRival(buscaRival);
        if (CupoService.porGrupos(c)) builder.gruposEquipo(retoService.nombresDeGrupos(c.getId()));
        if (userId != null) {
            if (buscaRival) builder.puedoAceptarCon(retoService.gruposParaAceptar(c, userId));
            builder.yaConfirmado(asistenciaRepository.findByConvocatoriaIdAndUsuarioId(c.getId(), userId)
                    .map(a -> a.getEstado() == EstadoAsistencia.ASISTIRE || a.getEstado() == EstadoAsistencia.LISTA_ESPERA)
                    .orElse(false));
            builder.yaMiembroGrupo(grupo != null && grupoService.esMiembro(grupo, userId));
        }
        return builder.build();
    }

    /** Con quién jugaría quien abre el enlace: su equipo o el de quien le invitó. Un posible rival aún no tiene cuota. */
    private Long grupoDeQuienMira(Convocatoria c, Invitacion invitacion, boolean buscaRival) {
        Long suyo = cobroPartidoService.grupoDe(c, usuarioActualOpcional());
        return suyo != null || buscaRival ? suyo : cobroPartidoService.grupoDe(c, invitacion.getCreadoPor().getId());
    }

    // ── Invitado sin cuenta ─────────────────────────────────────────────

    public InvitadoExternoResponse apuntarInvitado(String token, InvitadoExternoRequest request) {
        Invitacion invitacion = cargar(token);
        assertAdmiteRespuestas(invitacion);
        if (invitacion.getConvocatoria().getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO) {
            throw new BusinessException("Esta convocatoria se juega por grupos: para apuntarte necesitas una cuenta.");
        }
        String codigo = nuevoToken(24);
        Asistencia asistencia = asistenciaService.registrarInvitadoExterno(
                invitacion,
                request.getNombre().trim(),
                request.getTelefono().trim(),
                sha256(codigo));
        invitacion.setUsos(invitacion.getUsos() + 1);
        invitacionRepository.save(invitacion);
        return InvitadoExternoResponse.builder()
                .asistenciaId(asistencia.getId())
                .codigoCancelacion(codigo)
                .estado(asistencia.getEstado())
                .build();
    }

    public void cancelarInvitado(String token, Long asistenciaId, String codigo) {
        Asistencia asistencia = asistenciaRepository.findById(asistenciaId)
                .orElseThrow(() -> new NotFoundException("No encontramos tu plaza: puede que ya se haya cancelado."));
        boolean mismoEnlace = asistencia.getInvitacion() != null && token.equals(asistencia.getInvitacion().getToken());
        boolean codigoValido = asistencia.getCodigoCancelacionHash() != null && codigo != null
                && MessageDigest.isEqual(
                        asistencia.getCodigoCancelacionHash().getBytes(StandardCharsets.US_ASCII),
                        sha256(codigo).getBytes(StandardCharsets.US_ASCII));
        if (!mismoEnlace || !codigoValido) {
            throw new ForbiddenException("No se pudo verificar que esta plaza sea tuya.");
        }
        asistenciaService.cancelarInvitadoExterno(asistencia);
    }

    // ── Usuario con cuenta ──────────────────────────────────────────────

    public AceptarInvitacionResponse aceptar(String token, AceptarInvitacionRequest request) {
        Invitacion invitacion = cargar(token);
        assertAdmiteRespuestas(invitacion);
        Usuario usuario = securityService.getCurrentUser();

        var asistencia = asistenciaService.confirmarPorInvitacion(invitacion, usuario);
        avisoService.marcarLeidoDesdeInvitacion(invitacion.getConvocatoria().getId(), usuario.getId());
        invitacion.setUsos(invitacion.getUsos() + 1);
        invitacionRepository.save(invitacion);

        AceptarInvitacionResponse.ResultadoGrupo resultado = AceptarInvitacionResponse.ResultadoGrupo.SIN_GRUPO;
        Grupo grupo = invitacion.getGrupo();
        boolean quiereUnirse = request == null || request.getUnirseAlGrupo() == null || request.getUnirseAlGrupo();
        if (grupo != null && quiereUnirse) {
            if (grupoService.esMiembro(grupo, usuario.getId())) {
                resultado = AceptarInvitacionResponse.ResultadoGrupo.YA_MIEMBRO;
            } else if (Boolean.TRUE.equals(invitacion.getUnionDirecta())) {
                grupoService.unirPorInvitacion(grupo, usuario, invitacion.getCreadoPor());
                resultado = AceptarInvitacionResponse.ResultadoGrupo.UNIDO;
            } else {
                grupoService.solicitarUnion(grupo, usuario, invitacion.getCreadoPor());
                resultado = AceptarInvitacionResponse.ResultadoGrupo.SOLICITUD_ENVIADA;
            }
        }
        return AceptarInvitacionResponse.builder()
                .convocatoriaId(invitacion.getConvocatoria().getId())
                .asistenciaId(asistencia.getId())
                .estado(asistencia.getEstado())
                .grupo(resultado)
                .grupoNombre(grupo != null ? grupo.getNombre() : null)
                .build();
    }

    /** Con el enlace de quien organiza el partido, otro grupo acepta ser el rival. */
    public void aceptarReto(String token, Long grupoId) {
        Invitacion invitacion = cargar(token);
        if (!Boolean.TRUE.equals(invitacion.getActivo())) throw new BusinessException("Este enlace de invitación ya no está activo.");
        retoService.aceptarPorEnlace(invitacion, grupoId);
    }

    // ── Utilidades ──────────────────────────────────────────────────────

    private Invitacion cargar(String token) {
        if (token == null || token.length() > 64) {
            throw new NotFoundException("Esta invitación no existe.");
        }
        return invitacionRepository.findByToken(token)
                .orElseThrow(() -> new NotFoundException("Esta invitación no existe o fue eliminada."));
    }

    Estado estado(Invitacion invitacion, long confirmados) {
        Convocatoria c = invitacion.getConvocatoria();
        LocalDateTime now = LocalDateTime.now();
        if (!Boolean.TRUE.equals(invitacion.getActivo())) return Estado.INACTIVA;
        if (c.getEstado() == EstadoConvocatoria.CANCELADA) return Estado.CANCELADA;
        if (c.getEstado() == EstadoConvocatoria.BORRADOR) return Estado.NO_PUBLICADA;
        if (c.getEstado() != EstadoConvocatoria.ABIERTA
                || ConvocatoriaScheduleHelper.isEventScheduleInPast(c.getFechaHora(), now)) return Estado.CADUCADA;
        if (invitacion.getMaxUsos() != null && invitacion.getUsos() >= invitacion.getMaxUsos()) return Estado.INACTIVA;
        if (ConvocatoriaScheduleHelper.isInscripcionCerrada(c, now)) return Estado.CERRADA;
        int plazas = cupoService.plazasTotales(c);
        if (plazas > 0 && confirmados >= plazas) return Estado.COMPLETA;
        return Estado.VALIDA;
    }

    private void assertAdmiteRespuestas(Invitacion invitacion) {
        Convocatoria c = invitacion.getConvocatoria();
        long confirmados = asistenciaRepository.countByConvocatoriaIdAndEstado(c.getId(), EstadoAsistencia.ASISTIRE);
        Estado estado = estado(invitacion, confirmados);
        switch (estado) {
            case VALIDA -> { }
            case COMPLETA -> {
                if (!"LISTA_ESPERA".equals(c.getManejoExcedente())) {
                    throw new BusinessException("La convocatoria está completa.");
                }
            }
            case CERRADA -> ConvocatoriaScheduleHelper.assertInscripcionAbierta(c, LocalDateTime.now());
            case CANCELADA -> throw new BusinessException("Esta convocatoria fue cancelada.");
            case NO_PUBLICADA -> throw new BusinessException("Esta convocatoria todavía no está publicada.");
            case CADUCADA -> throw new BusinessException("Esta convocatoria ya no admite confirmaciones.");
            case INACTIVA -> throw new BusinessException("Este enlace de invitación ya no está activo.");
        }
    }

    private InvitacionResponse toResponse(Invitacion i) {
        return InvitacionResponse.builder()
                .token(i.getToken())
                .path("/i/" + i.getToken())
                .convocatoriaId(i.getConvocatoria().getId())
                .grupoId(i.getGrupo() != null ? i.getGrupo().getId() : null)
                .grupoNombre(i.getGrupo() != null ? i.getGrupo().getNombre() : null)
                .unionDirecta(Boolean.TRUE.equals(i.getUnionDirecta()))
                .usos(i.getUsos())
                .expiraEn(i.getExpiraEn())
                .permiteSinRegistro(i.getConvocatoria().getModoFormacion() != ModoFormacion.EQUIPOS_POR_GRUPO)
                .build();
    }

    private static Long usuarioActualOpcional() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof UserDetailsImpl user) {
            return user.getId();
        }
        return null;
    }

    static String nuevoToken(int bytes) {
        byte[] buf = new byte[bytes];
        RANDOM.nextBytes(buf);
        return TOKEN_ENCODER.encodeToString(buf);
    }

    static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 no disponible", e);
        }
    }
}
