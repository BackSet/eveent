package com.event.backend.service;

import com.event.backend.exception.ForbiddenException;
import com.event.backend.model.Asistencia;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.EstadoConvocatoria;
import com.event.backend.model.ModoFormacion;
import com.event.backend.model.TipoInvitacion;
import com.event.backend.model.RolGrupo;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import com.event.backend.repository.GrupoJugadorRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.repository.RetoGrupoRepository;
import com.event.backend.security.SecurityService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class ConvocatoriaAccessService {

    private final SecurityService securityService;
    private final AsistenciaRepository asistenciaRepository;
    private final GrupoRepository grupoRepository;
    private final RetoGrupoRepository retoGrupoRepository;
    private final GrupoJugadorRepository grupoJugadorRepository;
    private final ConvocatoriaGrupoEquipoRepository convocatoriaGrupoEquipoRepository;

    public boolean isOwnerOrSuperAdmin(Convocatoria convocatoria, Long userId) {
        return isOwner(convocatoria, userId) || securityService.isSuperAdmin();
    }

    public boolean isOwner(Convocatoria convocatoria, Long userId) {
        if (userId == null) return false;
        return convocatoria.getCreadoPor() != null && convocatoria.getCreadoPor().getId().equals(userId);
    }

    public boolean canManageAny() {
        return securityService.isSuperAdmin()
                || securityService.hasAnyAuthority(
                        "editar_convocatorias",
                        "cancelar_convocatorias",
                        "eliminar_convocatorias");
    }

    /**
     * Permiso sobre partidos de otras personas. Lo tiene cualquiera que se registra como organizador, así que en los
     * privados no vale: a esos solo llega quien los organiza, la gente invitada y el superadministrador.
     */
    private boolean gestionaAjena(Convocatoria convocatoria, String permiso) {
        return securityService.isSuperAdmin() || (!esPrivada(convocatoria) && securityService.hasAuthority(permiso));
    }

    private boolean esPrivada(Convocatoria convocatoria) {
        return resolveTipo(convocatoria) != TipoInvitacion.ABIERTA;
    }

    public boolean canEdit(Convocatoria convocatoria, Long userId) {
        return isOwner(convocatoria, userId)
                || organizaAnfitrion(convocatoria, userId)
                || gestionaAjena(convocatoria, "editar_convocatorias");
    }

    public boolean canPublish(Convocatoria convocatoria, Long userId) {
        return isOwner(convocatoria, userId)
                || organizaAnfitrion(convocatoria, userId)
                || gestionaAjena(convocatoria, "editar_convocatorias");
    }

    public boolean canCancel(Convocatoria convocatoria, Long userId) {
        return isOwner(convocatoria, userId)
                || gestionaAjena(convocatoria, "cancelar_convocatorias");
    }

    public boolean canDelete(Convocatoria convocatoria, Long userId) {
        return isOwner(convocatoria, userId)
                || gestionaAjena(convocatoria, "eliminar_convocatorias");
    }

    public boolean canManageAttendance(Convocatoria convocatoria, Long userId) {
        return isOwner(convocatoria, userId)
                || isOrganizerOfConvocatoriaGroup(convocatoria, userId)
                || gestionaAjena(convocatoria, "editar_convocatorias");
    }

    /** En un partido entre grupos, quien organiza el rival solo gestiona a su gente y a su equipo. */
    public boolean canManageAsistencia(Asistencia asistencia, Long userId) {
        Convocatoria convocatoria = asistencia.getConvocatoria();
        if (canEdit(convocatoria, userId)) return true;
        return convocatoriaGrupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(convocatoria.getId()).stream()
                .filter(e -> organizaGrupo(e.getGrupo().getId(), userId))
                .anyMatch(e -> asistencia.getBando() != null
                        ? asistencia.getBando().getId().equals(e.getEquipo().getId())
                        : asistencia.getUsuario() != null && esMiembro(e.getGrupo().getId(), asistencia.getUsuario().getId()));
    }

    public boolean organizaGrupo(Long grupoId, Long userId) {
        return grupoJugadorRepository.existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(
                grupoId, userId, java.util.List.of(RolGrupo.CREADOR, RolGrupo.ORGANIZADOR));
    }

    public boolean canInviteRegisteredPlayers(Convocatoria convocatoria, Long userId) {
        return isOwner(convocatoria, userId)
                || isOrganizerOfConvocatoriaGroup(convocatoria, userId)
                || gestionaAjena(convocatoria, "editar_convocatorias");
    }

    /**
     * El superadministrador puede usar cualquier grupo.
     * El resto solo puede dirigir un evento a grupos que organiza (CREADOR u ORGANIZADOR de al menos uno).
     */
    public void assertCanUseGrupos(java.util.Collection<Long> grupoIds) {
        if (grupoIds == null) return;
        java.util.List<Long> ids = grupoIds.stream().filter(java.util.Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) return;
        if (securityService.isSuperAdmin()) {
            return;
        }
        Long userId = securityService.getCurrentUserId();
        boolean organizaAlguno = ids.stream().anyMatch(grupoId -> organizaGrupo(grupoId, userId));
        if (!organizaAlguno) {
            throw new ForbiddenException("Solo puedes usar grupos que organizas.");
        }
    }

    public boolean canView(Convocatoria convocatoria, Long userId) {
        if (convocatoria == null || userId == null) return false;
        if (isOwnerOrSuperAdmin(convocatoria, userId) || (canManageAny() && !esPrivada(convocatoria))) return true;

        if (convocatoria.getEstado() == EstadoConvocatoria.BORRADOR) {
            return false;
        }

        TipoInvitacion tipo = resolveTipo(convocatoria);

        return switch (tipo) {
            case ABIERTA -> true;
            // También quien recibió el enlace y quien tiene que decir si su grupo acepta el reto.
            case GRUPO -> isGroupMember(convocatoria, userId) || hasInvitationRecord(convocatoria.getId(), userId)
                    || retoGrupoRepository.leTocaContestar(convocatoria.getId(), userId);
            case MANUAL -> hasInvitationRecord(convocatoria.getId(), userId);
        };
    }

    public boolean canSelfRegister(Convocatoria convocatoria, Long userId) {
        if (convocatoria == null || userId == null) return false;
        if (isOwnerOrSuperAdmin(convocatoria, userId)) return true;

        if (convocatoria.getEstado() != EstadoConvocatoria.ABIERTA
                && convocatoria.getEstado() != EstadoConvocatoria.EN_PROGRESO) {
            return false;
        }

        TipoInvitacion tipo = resolveTipo(convocatoria);

        return switch (tipo) {
            case ABIERTA -> true;
            case GRUPO -> isGroupMember(convocatoria, userId) || hasInvitationRecord(convocatoria.getId(), userId);
            case MANUAL -> hasInvitationRecord(convocatoria.getId(), userId);
        };
    }

    public void assertCanView(Convocatoria convocatoria, Long userId) {
        if (!canView(convocatoria, userId)) {
            throw new ForbiddenException(accessDeniedMessage(convocatoria));
        }
    }

    public void assertCanSelfRegister(Convocatoria convocatoria, Long userId) {
        if (!canSelfRegister(convocatoria, userId)) {
            throw new ForbiddenException(accessDeniedMessage(convocatoria));
        }
    }

    public String accessDeniedMessage(Convocatoria convocatoria) {
        return switch (resolveTipo(convocatoria)) {
            case ABIERTA -> "No tienes acceso a esta convocatoria.";
            case GRUPO -> "Esta convocatoria es solo para miembros del grupo seleccionado.";
            case MANUAL -> "Esta convocatoria es solo para jugadores invitados individualmente.";
        };
    }

    private TipoInvitacion resolveTipo(Convocatoria convocatoria) {
        return convocatoria.getTipoInvitacion() != null
                ? convocatoria.getTipoInvitacion()
                : TipoInvitacion.ABIERTA;
    }

    private boolean hasInvitationRecord(Long convocatoriaId, Long userId) {
        return asistenciaRepository.findByConvocatoriaIdAndUsuarioId(convocatoriaId, userId).isPresent();
    }

    private boolean isGroupMember(Convocatoria convocatoria, Long userId) {
        if (convocatoria.getGrupo() != null && esMiembro(convocatoria.getGrupo().getId(), userId)) return true;
        return convocatoria.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO
                && !convocatoriaGrupoEquipoRepository.findParticipatingGroupsForUser(convocatoria.getId(), userId).isEmpty();
    }

    private boolean esMiembro(Long grupoId, Long userId) {
        return grupoRepository.findById(grupoId)
                .map(grupo -> grupo.getMiembros().stream().anyMatch(m -> m.getId().equals(userId)))
                .orElse(false);
    }

    /** El grupo del partido o, si es entre grupos, el que lo organiza: el primero. */
    private boolean organizaAnfitrion(Convocatoria convocatoria, Long userId) {
        if (convocatoria == null || userId == null) return false;
        if (convocatoria.getGrupo() != null) return organizaGrupo(convocatoria.getGrupo().getId(), userId);
        return convocatoriaGrupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(convocatoria.getId()).stream()
                .findFirst()
                .map(e -> organizaGrupo(e.getGrupo().getId(), userId))
                .orElse(false);
    }

    private boolean isOrganizerOfConvocatoriaGroup(Convocatoria convocatoria, Long userId) {
        if (convocatoria == null || userId == null) return false;
        java.util.List<Long> grupoIds = new java.util.ArrayList<>();
        if (convocatoria.getGrupo() != null) {
            grupoIds.add(convocatoria.getGrupo().getId());
        }
        grupoIds.addAll(convocatoriaGrupoEquipoRepository.findGrupoIdsByConvocatoriaId(convocatoria.getId()));
        return grupoIds.stream().distinct().anyMatch(grupoId -> organizaGrupo(grupoId, userId));
    }
}
