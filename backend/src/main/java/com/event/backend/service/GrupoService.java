package com.event.backend.service;

import com.event.backend.dto.grupo.GrupoMiembroResponse;
import com.event.backend.dto.grupo.GrupoRequest;
import com.event.backend.dto.grupo.GrupoResponse;
import com.event.backend.dto.grupo.SolicitudGrupoResponse;
import com.event.backend.exception.BusinessException;
import com.event.backend.model.EstadoSolicitudGrupo;
import com.event.backend.model.SolicitudGrupo;
import com.event.backend.repository.SolicitudGrupoRepository;
import com.event.backend.dto.usuario.UsuarioPosicionDto;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.Grupo;
import com.event.backend.model.GrupoJugador;
import com.event.backend.model.GrupoJugadorId;
import com.event.backend.model.RolGrupo;
import com.event.backend.model.Usuario;
import com.event.backend.model.UsuarioPosicion;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.repository.GrupoJugadorRepository;
import com.event.backend.repository.UsuarioRepository;
import com.event.backend.repository.UsuarioPosicionRepository;
import com.event.backend.security.SecurityService;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class GrupoService {

    private final GrupoRepository grupoRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final UsuarioRepository usuarioRepository;
    private final SecurityService securityService;
    private final UsuarioPosicionRepository usuarioPosicionRepository;
    private final GrupoJugadorRepository grupoJugadorRepository;
    private final SolicitudGrupoRepository solicitudGrupoRepository;
    private final CajaService cajaService;

    @Transactional(readOnly = true)
    public List<GrupoResponse> findAll() {
        if (canManageAnyGroup()) {
            return grupoRepository.findAll().stream()
                    .map(this::toResponse)
                    .toList();
        }
        Long userId = securityService.getCurrentUserId();
        return grupoRepository.findByCreadoPorIdOrMiembroId(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public GrupoResponse findById(Long id) {
        Grupo grupo = grupoRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + id));
        
        Long currentUserId = securityService.getCurrentUserId();
        boolean isCreator = grupo.getCreadoPor().getId().equals(currentUserId);
        boolean isMember = grupo.getMiembros().stream().anyMatch(m -> m.getId().equals(currentUserId));
        
        if (!isCreator && !isMember && !canManageAnyGroup()) {
            throw new ForbiddenException("No tienes permiso para ver este grupo");
        }
        return toResponse(grupo);
    }

    public GrupoResponse create(GrupoRequest request) {
        Usuario creador = securityService.getCurrentUser();
        List<Usuario> miembros = new ArrayList<>();
        if (request.getMiembroIds() != null && !request.getMiembroIds().isEmpty()) {
            miembros = usuarioRepository.findAllById(request.getMiembroIds());
        }

        Grupo grupo = Grupo.builder()
                .nombre(request.getNombre())
                .descripcion(request.getDescripcion())
                .creadoPor(creador)
                .miembros(miembros)
                .build();

        grupo = grupoRepository.save(grupo);
        ensureCreatorMembership(grupo, creador);
        return toResponse(grupo);
    }

    public GrupoResponse update(Long id, GrupoRequest request) {
        Grupo grupo = grupoRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + id));

        if (!canEditGroup(grupo)) {
            throw new ForbiddenException("No tienes permiso para editar este grupo");
        }

        if (request.getNombre() != null) grupo.setNombre(request.getNombre());
        if (request.getDescripcion() != null) grupo.setDescripcion(request.getDescripcion());

        if (request.getMiembroIds() != null) {
            List<Usuario> miembros = usuarioRepository.findAllById(request.getMiembroIds());
            Long creadorId = grupo.getCreadoPor().getId();
            if (miembros.stream().noneMatch(u -> u.getId().equals(creadorId))) {
                miembros.add(grupo.getCreadoPor());
            }
            grupo.getMiembros().clear();
            grupo.getMiembros().addAll(miembros);
        }

        grupo = grupoRepository.save(grupo);
        ensureCreatorMembership(grupo, grupo.getCreadoPor());
        return toResponse(grupo);
    }

    @Transactional(readOnly = true)
    public List<GrupoMiembroResponse> findJugadores(Long grupoId) {
        Grupo grupo = loadAndAssertCanView(grupoId);
        return toMiembrosDetalle(grupo);
    }

    public GrupoResponse addJugador(Long grupoId, Long usuarioId) {
        Grupo grupo = grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
        assertCanManageMembers(grupo);
        Usuario usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new NotFoundException("Usuario no encontrado con id: " + usuarioId));
        if (grupo.getMiembros().stream().noneMatch(u -> u.getId().equals(usuarioId))) {
            grupo.getMiembros().add(usuario);
        }
        grupo = grupoRepository.save(grupo);
        saveMembership(grupo, usuario, RolGrupo.JUGADOR);
        return toResponse(grupo);
    }

    public GrupoResponse removeJugador(Long grupoId, Long usuarioId) {
        Grupo grupo = grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
        assertCanManageMembers(grupo);
        if (grupo.getCreadoPor().getId().equals(usuarioId)) {
            throw new com.event.backend.exception.BusinessException("No puedes quitar al creador del grupo.");
        }
        grupoJugadorRepository.deleteMembresia(grupoId, usuarioId);
        // El contexto se limpió tras el DELETE: se recarga el grupo con sus miembros actuales.
        grupo = grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
        return toResponse(grupo);
    }

    public GrupoResponse assignOrganizador(Long grupoId, Long usuarioId) {
        Grupo grupo = grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
        assertCanAssignOrganizers(grupo);
        Usuario usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new NotFoundException("Usuario no encontrado con id: " + usuarioId));
        if (grupo.getMiembros().stream().noneMatch(u -> u.getId().equals(usuarioId))) {
            grupo.getMiembros().add(usuario);
            grupoRepository.save(grupo);
        }
        saveMembership(grupo, usuario, RolGrupo.ORGANIZADOR);
        return toResponse(grupo);
    }

    public GrupoResponse removeOrganizador(Long grupoId, Long usuarioId) {
        Grupo grupo = grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
        assertCanAssignOrganizers(grupo);
        if (grupo.getCreadoPor().getId().equals(usuarioId)) {
            throw new com.event.backend.exception.BusinessException("El creador no puede perder el rol CREADOR.");
        }
        GrupoJugador membresia = grupoJugadorRepository.findByIdGrupoIdAndIdUsuarioId(grupoId, usuarioId)
                .orElseThrow(() -> new NotFoundException("Miembro no encontrado en el grupo."));
        membresia.setRolGrupo(RolGrupo.JUGADOR);
        membresia.setAsignadoPor(securityService.getCurrentUser());
        grupoJugadorRepository.save(membresia);
        return toResponse(grupo);
    }

    public void delete(Long id) {
        Grupo grupo = grupoRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + id));

        if (!canDeleteGroup(grupo)) {
            throw new ForbiddenException("No tienes permiso para eliminar este grupo");
        }

        cajaService.assertSinDinero(id);
        convocatoriaRepository.nullifyGrupo(id);
        grupoRepository.delete(grupo);
    }

    // ── Incorporaciones desde invitaciones ──────────────────────────────

    /** True si el usuario actual puede añadir o quitar miembros del grupo. */
    @Transactional(readOnly = true)
    public boolean puedeGestionarMiembros(Grupo grupo) {
        return grupo != null
                && (isGroupOrganizerOrCreator(grupo) || securityService.isSuperAdmin());
    }

    /** El grupo, solo si el usuario actual está en él. */
    @Transactional(readOnly = true)
    public Grupo cargarVisible(Long grupoId) {
        return loadAndAssertCanView(grupoId);
    }

    /** El grupo, solo si el usuario actual lo organiza. */
    @Transactional(readOnly = true)
    public Grupo cargarGestionable(Long grupoId) {
        Grupo grupo = grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
        if (!puedeGestionarMiembros(grupo)) {
            throw new ForbiddenException("Solo quien organiza el grupo puede hacer esto.");
        }
        return grupo;
    }

    public boolean esMiembro(Grupo grupo, Long usuarioId) {
        return grupo.getMiembros().stream().anyMatch(u -> u.getId().equals(usuarioId));
    }

    public Set<Long> organizadorIds(Grupo grupo) {
        Set<Long> ids = grupoJugadorRepository.findByIdGrupoIdOrderByUsuarioNombreAsc(grupo.getId()).stream()
                .filter(gj -> gj.getRolGrupo() != RolGrupo.JUGADOR)
                .map(gj -> gj.getUsuario().getId())
                .collect(Collectors.toSet());
        ids.add(grupo.getCreadoPor().getId());
        return ids;
    }

    /** Une al jugador como miembro (invitación del organizador). No cambia el rol de quien ya es miembro. */
    public void unirPorInvitacion(Grupo grupo, Usuario usuario, Usuario asignadoPor) {
        if (esMiembro(grupo, usuario.getId())) return;
        grupo.getMiembros().add(usuario);
        grupoRepository.save(grupo);
        GrupoJugador membresia = grupoJugadorRepository.findByIdGrupoIdAndIdUsuarioId(grupo.getId(), usuario.getId())
                .orElse(GrupoJugador.builder()
                        .id(new GrupoJugadorId(grupo.getId(), usuario.getId()))
                        .grupo(grupo)
                        .usuario(usuario)
                        .rolGrupo(RolGrupo.JUGADOR)
                        .build());
        membresia.setAsignadoPor(asignadoPor);
        grupoJugadorRepository.save(membresia);
    }

    /** Registra una solicitud para unirse (invitación de un jugador). Devuelve false si ya es miembro o ya la pidió. */
    public boolean solicitarUnion(Grupo grupo, Usuario usuario, Usuario invitadoPor) {
        if (esMiembro(grupo, usuario.getId())) return false;
        if (solicitudGrupoRepository.existsByGrupoIdAndUsuarioIdAndEstado(grupo.getId(), usuario.getId(), EstadoSolicitudGrupo.PENDIENTE)) {
            return false;
        }
        solicitudGrupoRepository.save(SolicitudGrupo.builder()
                .grupo(grupo)
                .usuario(usuario)
                .invitadoPor(invitadoPor)
                .build());
        return true;
    }

    @Transactional(readOnly = true)
    public List<SolicitudGrupoResponse> findSolicitudes(Long grupoId) {
        Grupo grupo = grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
        assertCanManageMembers(grupo);
        return solicitudGrupoRepository.findByGrupoIdAndEstadoOrderByFechaCreacionAsc(grupoId, EstadoSolicitudGrupo.PENDIENTE)
                .stream().map(this::toSolicitudResponse).toList();
    }

    /** Solicitudes pendientes de todos los grupos que el usuario actual gestiona. */
    @Transactional(readOnly = true)
    public List<SolicitudGrupoResponse> findSolicitudesPendientesGestionadas() {
        List<Grupo> grupos = canManageAnyGroup()
                ? grupoRepository.findAll()
                : grupoRepository.findByCreadoPorIdOrMiembroId(securityService.getCurrentUserId()).stream()
                        .filter(this::isGroupOrganizerOrCreator)
                        .toList();
        if (grupos.isEmpty()) return List.of();
        return solicitudGrupoRepository.findByGrupoIdInAndEstadoOrderByFechaCreacionAsc(
                        grupos.stream().map(Grupo::getId).toList(), EstadoSolicitudGrupo.PENDIENTE)
                .stream().map(this::toSolicitudResponse).toList();
    }

    public SolicitudGrupoResponse resolverSolicitud(Long solicitudId, boolean aprobar) {
        SolicitudGrupo solicitud = solicitudGrupoRepository.findById(solicitudId)
                .orElseThrow(() -> new NotFoundException("Solicitud no encontrada"));
        assertCanManageMembers(solicitud.getGrupo());
        if (solicitud.getEstado() != EstadoSolicitudGrupo.PENDIENTE) {
            throw new BusinessException("Esta solicitud ya fue resuelta.");
        }
        Usuario actual = securityService.getCurrentUser();
        if (aprobar) {
            unirPorInvitacion(solicitud.getGrupo(), solicitud.getUsuario(), actual);
        }
        solicitud.setEstado(aprobar ? EstadoSolicitudGrupo.APROBADA : EstadoSolicitudGrupo.RECHAZADA);
        solicitud.setFechaResolucion(java.time.LocalDateTime.now());
        solicitud.setResueltaPor(actual);
        return toSolicitudResponse(solicitudGrupoRepository.save(solicitud));
    }

    private SolicitudGrupoResponse toSolicitudResponse(SolicitudGrupo s) {
        return SolicitudGrupoResponse.builder()
                .id(s.getId())
                .grupoId(s.getGrupo().getId())
                .grupoNombre(s.getGrupo().getNombre())
                .usuarioId(s.getUsuario().getId())
                .usuarioNombre(s.getUsuario().getNombre())
                .usuarioUsername(s.getUsuario().getUsername())
                .invitadoPorNombre(s.getInvitadoPor() != null ? s.getInvitadoPor().getNombre() : null)
                .estado(s.getEstado())
                .fechaCreacion(s.getFechaCreacion())
                .build();
    }

    /**
     * Solo el superadministrador alcanza los grupos ajenos. "editar_grupos" y "eliminar_grupos" los tiene cualquiera que
     * se registra como organizador, así que valen únicamente dentro de los grupos que organiza.
     */
    private boolean canManageAnyGroup() {
        return securityService.isSuperAdmin();
    }

    private boolean canEditGroup(Grupo grupo) {
        return isGroupCreator(grupo)
                || securityService.isSuperAdmin()
                || (securityService.hasAuthority("editar_grupos") && isGroupOrganizerOrCreator(grupo));
    }

    private boolean canDeleteGroup(Grupo grupo) {
        return isGroupCreator(grupo)
                || securityService.isSuperAdmin()
                || (securityService.hasAuthority("eliminar_grupos") && isGroupOrganizerOrCreator(grupo));
    }

    private boolean isGroupCreator(Grupo grupo) {
        Long currentUserId = securityService.getCurrentUserId();
        return grupo.getCreadoPor() != null && grupo.getCreadoPor().getId().equals(currentUserId);
    }

    private boolean isGroupOrganizerOrCreator(Grupo grupo) {
        Long currentUserId = securityService.getCurrentUserId();
        return isGroupCreator(grupo)
                || grupoJugadorRepository.existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(
                        grupo.getId(), currentUserId, List.of(RolGrupo.CREADOR, RolGrupo.ORGANIZADOR));
    }

    private Grupo loadAndAssertCanView(Long grupoId) {
        Grupo grupo = grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
        Long currentUserId = securityService.getCurrentUserId();
        boolean isCreator = grupo.getCreadoPor().getId().equals(currentUserId);
        boolean isMember = grupo.getMiembros().stream().anyMatch(m -> m.getId().equals(currentUserId));
        if (!isCreator && !isMember && !canManageAnyGroup()) {
            throw new ForbiddenException("No tienes permiso para ver este grupo");
        }
        return grupo;
    }

    private void assertCanManageMembers(Grupo grupo) {
        if (!isGroupOrganizerOrCreator(grupo) && !securityService.isSuperAdmin()) {
            throw new ForbiddenException("No tienes permiso para gestionar miembros de este grupo");
        }
    }

    private void assertCanAssignOrganizers(Grupo grupo) {
        if (!isGroupCreator(grupo) && !securityService.isSuperAdmin()) {
            throw new ForbiddenException("Solo el creador del grupo puede asignar organizadores.");
        }
    }

    private void ensureCreatorMembership(Grupo grupo, Usuario creador) {
        if (grupo.getMiembros().stream().noneMatch(u -> u.getId().equals(creador.getId()))) {
            grupo.getMiembros().add(creador);
            grupoRepository.save(grupo);
        }
        saveMembership(grupo, creador, RolGrupo.CREADOR);
    }

    private void saveMembership(Grupo grupo, Usuario usuario, RolGrupo rolGrupo) {
        GrupoJugador membresia = grupoJugadorRepository.findByIdGrupoIdAndIdUsuarioId(grupo.getId(), usuario.getId())
                .orElse(GrupoJugador.builder()
                        .id(new GrupoJugadorId(grupo.getId(), usuario.getId()))
                        .grupo(grupo)
                        .usuario(usuario)
                        .build());
        membresia.setRolGrupo(rolGrupo);
        membresia.setAsignadoPor(securityService.getCurrentUser());
        grupoJugadorRepository.save(membresia);
    }

    private GrupoResponse toResponse(Grupo grupo) {
        List<Long> miembroIds = grupo.getMiembros().stream().map(Usuario::getId).toList();
        List<String> miembroNombres = grupo.getMiembros().stream().map(Usuario::getNombre).toList();

        List<UsuarioPosicion> posiciones = miembroIds.isEmpty() ? List.of() :
                usuarioPosicionRepository.findByUsuarioIdIn(miembroIds);
        Map<Long, List<UsuarioPosicion>> posicionesByUser = posiciones.stream()
                .collect(Collectors.groupingBy(up -> up.getId().getUsuarioId()));

        List<GrupoMiembroResponse> miembrosDetalle = toMiembrosDetalle(grupo);

        return GrupoResponse.builder()
                .id(grupo.getId())
                .nombre(grupo.getNombre())
                .descripcion(grupo.getDescripcion())
                .creadoPorId(grupo.getCreadoPor().getId())
                .creadoPorNombre(grupo.getCreadoPor().getNombre())
                .fechaCreacion(grupo.getFechaCreacion())
                .miembroIds(miembroIds)
                .miembroNombres(miembroNombres)
                .miembros(miembrosDetalle)
                .puedeGestionar(isGroupOrganizerOrCreator(grupo) || canManageAnyGroup())
                .puedeAsignarOrganizadores(isGroupCreator(grupo) || securityService.isSuperAdmin())
                .puedeEditar(canEditGroup(grupo))
                .puedeEliminar(canDeleteGroup(grupo))
                .cuentasActivas(grupo.getCuentasActivas())
                .build();
    }

    private List<GrupoMiembroResponse> toMiembrosDetalle(Grupo grupo) {
        // El superadministrador también llega aquí; los cumpleaños son solo para la gente del grupo.
        Long yo = securityService.getCurrentUserId();
        boolean esDelGrupo = grupo.getCreadoPor().getId().equals(yo) || esMiembro(grupo, yo);
        List<Long> miembroIds = grupo.getMiembros().stream().map(Usuario::getId).toList();
        List<UsuarioPosicion> posiciones = miembroIds.isEmpty() ? List.of() :
                usuarioPosicionRepository.findByUsuarioIdIn(miembroIds);
        Map<Long, List<UsuarioPosicion>> posicionesByUser = posiciones.stream()
                .collect(Collectors.groupingBy(up -> up.getId().getUsuarioId()));
        Map<Long, RolGrupo> rolesByUser = grupoJugadorRepository.findByIdGrupoIdOrderByUsuarioNombreAsc(grupo.getId()).stream()
                .collect(Collectors.toMap(gj -> gj.getUsuario().getId(), GrupoJugador::getRolGrupo, (a, b) -> a));

        return grupo.getMiembros().stream()
                .map(u -> {
                    List<UsuarioPosicionDto> userPosDtos = posicionesByUser.getOrDefault(u.getId(), List.of()).stream()
                            .map(up -> UsuarioPosicionDto.builder()
                                    .posicionId(up.getPosicion().getId())
                                    .posicionNombre(up.getPosicion().getNombre())
                                    .posicionAbreviatura(up.getPosicion().getAbreviatura())
                                    .deporteId(up.getPosicion().getDeporte().getId())
                                    .deporteNombre(up.getPosicion().getDeporte().getNombre())
                                    .prioridad(up.getPrioridad())
                                    .build())
                            .toList();

                    return GrupoMiembroResponse.builder()
                            .id(u.getId())
                            .nombre(u.getNombre())
                            .username(u.getUsername())
                            .email(u.getEmail())
                            .numeroCamiseta(u.getNumeroCamiseta())
                            .cumpleanos(esDelGrupo ? u.getCumpleanos() : null)
                            .rolGrupo(rolesByUser.getOrDefault(u.getId(), RolGrupo.JUGADOR).name())
                            .posiciones(userPosDtos)
                            .fechaFinSuspension(u.getFechaFinSuspension())
                            .motivoSuspension(u.getMotivoSuspension())
                            .build();
                })
                .toList();
    }
}
