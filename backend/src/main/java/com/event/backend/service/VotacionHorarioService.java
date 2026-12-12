package com.event.backend.service;

import com.event.backend.dto.votacion.VotacionRequest;
import com.event.backend.dto.votacion.VotacionResponse;
import com.event.backend.dto.votacion.VotoPublicoRequest;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.*;
import com.event.backend.repository.*;
import com.event.backend.security.SecurityService;
import com.event.backend.security.UserDetailsImpl;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Votaciones de horario para partidos: el organizador propone horarios, el grupo (o quien reciba el enlace)
 * marca los que le sirven y, al cerrar, se crea la convocatoria con el horario elegido.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class VotacionHorarioService {

    private static final List<RolGrupo> ROLES_ORGANIZA = List.of(RolGrupo.CREADOR, RolGrupo.ORGANIZADOR);

    private final VotacionHorarioRepository votacionRepository;
    private final VotacionVotanteRepository votanteRepository;
    private final DeporteRepository deporteRepository;
    private final GrupoRepository grupoRepository;
    private final GrupoJugadorRepository grupoJugadorRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final AsistenciaService asistenciaService;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final SecurityService securityService;

    // ── Crear ───────────────────────────────────────────────────────────

    public VotacionResponse crear(VotacionRequest request) {
        if (!securityService.isSuperAdmin() && !securityService.hasAuthority("crear_convocatorias")) {
            throw new ForbiddenException("No tienes permiso para organizar partidos.");
        }
        convocatoriaAccessService.assertCanUseGrupos(List.of(request.getGrupoId()));
        Usuario creador = securityService.getCurrentUser();
        Deporte deporte = deporteRepository.findById(request.getDeporteId())
                .orElseThrow(() -> new NotFoundException("Deporte no encontrado"));
        Grupo grupo = grupoRepository.findById(request.getGrupoId())
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado"));

        LocalDateTime now = LocalDateTime.now();
        List<LocalDateTime> horarios = request.getHorarios().stream()
                .map(h -> h.withSecond(0).withNano(0))
                .distinct()
                .sorted()
                .toList();
        if (horarios.size() < 2) {
            throw new BusinessException("Propón al menos dos horarios distintos.");
        }
        for (LocalDateTime h : horarios) {
            if (ConvocatoriaScheduleHelper.isEventScheduleInPast(h, now)) {
                throw new BusinessException("Todos los horarios deben ser futuros (los de hoy, al menos una hora después de ahora).");
            }
        }

        LocalDateTime cierraEn = request.getCierraEn();
        if (request.getModoCierre() == ModoCierreVotacion.AUTOMATICO && cierraEn == null) {
            throw new BusinessException("Indica cuándo se cierra la votación para crear el partido automáticamente.");
        }
        if (cierraEn != null) {
            cierraEn = cierraEn.withSecond(0).withNano(0);
            if (!cierraEn.isAfter(now)) {
                throw new BusinessException("El cierre de la votación debe ser en el futuro.");
            }
            if (cierraEn.isAfter(horarios.get(0))) {
                throw new BusinessException("La votación debe cerrarse antes del primer horario propuesto.");
            }
        }

        String titulo = request.getTitulo() != null && !request.getTitulo().isBlank()
                ? request.getTitulo().trim()
                : deporte.getNombre() + " · ¿qué horario?";

        VotacionHorario votacion = VotacionHorario.builder()
                .token(InvitacionService.nuevoToken(18))
                .titulo(titulo)
                .deporte(deporte)
                .lugar(request.getLugar() != null && !request.getLugar().isBlank() ? request.getLugar().trim() : null)
                .cupoMaximo(request.getCupoMaximo() != null ? request.getCupoMaximo() : 0)
                .duracionMinutos(request.getDuracionMinutos() != null ? request.getDuracionMinutos() : 90)
                .horasLimiteAntes(request.getHorasLimiteAntes())
                .grupo(grupo)
                .creadoPor(creador)
                .modoCierre(request.getModoCierre())
                .cierraEn(cierraEn)
                .build();
        for (LocalDateTime h : horarios) {
            votacion.getOpciones().add(VotacionOpcion.builder().votacion(votacion).fechaHora(h).build());
        }
        votacion = votacionRepository.save(votacion);
        return toResponse(votacion, creador.getId(), false);
    }

    // ── Consultar ───────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<VotacionResponse> listar() {
        Long userId = securityService.getCurrentUserId();
        List<Long> grupoIds = grupoRepository.findByCreadoPorIdOrMiembroId(userId).stream()
                .map(Grupo::getId)
                .toList();
        List<VotacionHorario> votaciones = grupoIds.isEmpty()
                ? votacionRepository.findByCreadoPorIdOrderByFechaCreacionDesc(userId)
                : votacionRepository.findVisibles(userId, grupoIds);
        return votaciones.stream().map(v -> toResponse(v, userId, false)).toList();
    }

    @Transactional(readOnly = true)
    public VotacionResponse obtener(Long id) {
        Long userId = securityService.getCurrentUserId();
        VotacionHorario votacion = cargar(id);
        if (!puedeVer(votacion, userId)) {
            throw new ForbiddenException("Esta votación es solo para los miembros del grupo.");
        }
        return toResponse(votacion, userId, false);
    }

    /** Vista del enlace público: sin nombres de votantes; si hay sesión, con lo que votó esa persona. */
    @Transactional(readOnly = true)
    public VotacionResponse obtenerPublica(String token) {
        VotacionHorario votacion = cargarPorToken(token);
        return toResponse(votacion, usuarioActualOpcional(), true);
    }

    // ── Votar ───────────────────────────────────────────────────────────

    public VotacionResponse votar(Long id, List<Long> opcionIds) {
        Usuario usuario = securityService.getCurrentUser();
        VotacionHorario votacion = cargar(id);
        if (!esMiembro(votacion, usuario.getId()) && !esCreador(votacion, usuario.getId())) {
            throw new ForbiddenException("Solo los miembros del grupo pueden votar desde la app; usa el enlace de la votación.");
        }
        VotacionVotante votante = votanteRepository.findByVotacionIdAndUsuarioId(id, usuario.getId())
                .orElseGet(() -> VotacionVotante.builder().votacion(votacion).usuario(usuario).build());
        aplicarVoto(votacion, votante, opcionIds);
        return toResponse(votacion, usuario.getId(), false);
    }

    /** Voto por enlace: con sesión vota con su cuenta; sin sesión, con nombre y el token de su navegador. */
    public VotacionResponse votarPublico(String token, VotoPublicoRequest request) {
        VotacionHorario votacion = cargarPorToken(token);
        Long userId = usuarioActualOpcional();
        VotacionVotante votante;
        if (userId != null) {
            Usuario usuario = securityService.getCurrentUser();
            votante = votanteRepository.findByVotacionIdAndUsuarioId(votacion.getId(), userId)
                    .orElseGet(() -> VotacionVotante.builder().votacion(votacion).usuario(usuario).build());
        } else {
            String hash = InvitacionService.sha256(request.getVotanteToken());
            votante = votanteRepository.findByVotacionIdAndTokenHash(votacion.getId(), hash)
                    .orElseGet(() -> VotacionVotante.builder().votacion(votacion).tokenHash(hash).build());
            votante.setNombreExterno(request.getNombre().trim());
        }
        aplicarVoto(votacion, votante, request.getOpcionIds());
        VotacionResponse response = toResponse(votacion, userId, true);
        if (userId == null) {
            response.setMisOpciones(votante.getId() == null ? List.of()
                    : votante.getOpciones().stream().map(VotacionOpcion::getId).sorted().toList());
            response.setYaVote(!response.getMisOpciones().isEmpty());
        }
        return response;
    }

    private void aplicarVoto(VotacionHorario votacion, VotacionVotante votante, List<Long> opcionIds) {
        LocalDateTime now = LocalDateTime.now();
        if (votacion.getEstado() != EstadoVotacion.ABIERTA
                || (votacion.getCierraEn() != null && !votacion.getCierraEn().isAfter(now))) {
            throw new BusinessException("La votación ya está cerrada.");
        }
        Map<Long, VotacionOpcion> porId = votacion.getOpciones().stream()
                .collect(Collectors.toMap(VotacionOpcion::getId, o -> o));
        Set<VotacionOpcion> elegidas = new HashSet<>();
        for (Long opcionId : new LinkedHashSet<>(opcionIds)) {
            VotacionOpcion opcion = porId.get(opcionId);
            if (opcion == null) {
                throw new BusinessException("Ese horario no pertenece a esta votación.");
            }
            if (ConvocatoriaScheduleHelper.isEventScheduleInPast(opcion.getFechaHora(), now)) {
                throw new BusinessException("Uno de los horarios elegidos ya no está disponible.");
            }
            elegidas.add(opcion);
        }
        if (elegidas.isEmpty()) {
            // Sin horarios: retira el voto.
            if (votante.getId() != null) {
                votanteRepository.delete(votante);
            }
            votante.getOpciones().clear();
            return;
        }
        votante.getOpciones().clear();
        votante.getOpciones().addAll(elegidas);
        votante.setFechaVoto(now);
        votanteRepository.save(votante);
    }

    // ── Cerrar, resolver y cancelar ─────────────────────────────────────

    public VotacionResponse cerrar(Long id) {
        Long userId = securityService.getCurrentUserId();
        VotacionHorario votacion = cargar(id);
        assertPuedeGestionar(votacion, userId);
        if (votacion.getEstado() != EstadoVotacion.ABIERTA) {
            throw new BusinessException("La votación no está abierta.");
        }
        cerrarInterno(votacion);
        return toResponse(votacion, userId, false);
    }

    public VotacionResponse resolver(Long id, Long opcionId) {
        Long userId = securityService.getCurrentUserId();
        VotacionHorario votacion = cargar(id);
        assertPuedeGestionar(votacion, userId);
        if (votacion.getEstado() != EstadoVotacion.ABIERTA && votacion.getEstado() != EstadoVotacion.PENDIENTE_DECISION) {
            throw new BusinessException("Esta votación ya está resuelta o cancelada.");
        }
        VotacionOpcion opcion = votacion.getOpciones().stream()
                .filter(o -> o.getId().equals(opcionId))
                .findFirst()
                .orElseThrow(() -> new BusinessException("Ese horario no pertenece a esta votación."));
        if (ConvocatoriaScheduleHelper.isEventScheduleInPast(opcion.getFechaHora(), LocalDateTime.now())) {
            throw new BusinessException("Ese horario ya pasó o es demasiado pronto: elige otro.");
        }
        resolverInterno(votacion, opcion);
        return toResponse(votacion, userId, false);
    }

    public VotacionResponse cancelar(Long id) {
        Long userId = securityService.getCurrentUserId();
        VotacionHorario votacion = cargar(id);
        assertPuedeGestionar(votacion, userId);
        if (votacion.getEstado() != EstadoVotacion.ABIERTA && votacion.getEstado() != EstadoVotacion.PENDIENTE_DECISION) {
            throw new BusinessException("Esta votación ya está resuelta o cancelada.");
        }
        votacion.setEstado(EstadoVotacion.CANCELADA);
        if (votacion.getFechaCierre() == null) votacion.setFechaCierre(LocalDateTime.now());
        votacionRepository.save(votacion);
        return toResponse(votacion, userId, false);
    }

    // ── Cierre automático (scheduler, sin sesión) ───────────────────────

    @Transactional(readOnly = true)
    public List<Long> idsPorCerrar(LocalDateTime now) {
        return votacionRepository.findByEstadoAndCierraEnLessThanEqual(EstadoVotacion.ABIERTA, now).stream()
                .map(VotacionHorario::getId)
                .toList();
    }

    /** Cierra una votación vencida en su propia transacción: un fallo no afecta a las demás. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void cerrarVencida(Long id) {
        VotacionHorario votacion = cargar(id);
        if (votacion.getEstado() == EstadoVotacion.ABIERTA) {
            cerrarInterno(votacion);
        }
    }

    void cerrarInterno(VotacionHorario votacion) {
        LocalDateTime now = LocalDateTime.now();
        votacion.setFechaCierre(now);
        if (votacion.getModoCierre() == ModoCierreVotacion.AUTOMATICO) {
            List<VotacionOpcion> ganadoras = ganadoras(votacion, votanteRepository.findByVotacionIdOrderByFechaVotoAsc(votacion.getId()));
            if (ganadoras.size() == 1
                    && !ConvocatoriaScheduleHelper.isEventScheduleInPast(ganadoras.get(0).getFechaHora(), now)) {
                resolverInterno(votacion, ganadoras.get(0));
                log.info("Votación {} cerrada: convocatoria creada para {}", votacion.getId(), ganadoras.get(0).getFechaHora());
                return;
            }
        }
        votacion.setEstado(EstadoVotacion.PENDIENTE_DECISION);
        votacionRepository.save(votacion);
        log.info("Votación {} cerrada: pendiente de decisión del organizador", votacion.getId());
    }

    /** Crea la convocatoria con el horario elegido e inscribe al grupo (sin depender de la sesión). */
    void resolverInterno(VotacionHorario votacion, VotacionOpcion opcion) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime fechaHora = opcion.getFechaHora();
        LocalDateTime limite = votacion.getHorasLimiteAntes() != null
                ? fechaHora.minusHours(votacion.getHorasLimiteAntes())
                : null;
        if (limite != null && !limite.isAfter(now)) {
            limite = null; // Ya no daría tiempo: sin fecha límite.
        }
        Convocatoria convocatoria = convocatoriaRepository.save(Convocatoria.builder()
                .titulo(votacion.getTitulo())
                .descripcion("Horario elegido por votación del grupo " + votacion.getGrupo().getNombre() + ".")
                .deporte(votacion.getDeporte())
                .fechaHora(fechaHora)
                .duracionEstimadaMinutos(votacion.getDuracionMinutos())
                .fechaHoraFin(fechaHora.plusMinutes(votacion.getDuracionMinutos()))
                .lugar(votacion.getLugar())
                .creadoPor(votacion.getCreadoPor())
                .estado(EstadoConvocatoria.ABIERTA)
                .cupoMaximo(votacion.getCupoMaximo())
                .fechaAperturaInscripcion(now)
                .fechaLimiteInscripcion(limite)
                .manejoExcedente("LISTA_ESPERA")
                .tipoInvitacion(TipoInvitacion.GRUPO)
                .modoFormacion(ModoFormacion.BALANCEADO)
                .grupo(votacion.getGrupo())
                .build());

        List<AsistenciaService.VotanteGanador> ganadores = votanteRepository
                .findByVotacionIdOrderByFechaVotoAsc(votacion.getId()).stream()
                .filter(v -> v.getOpciones().stream().anyMatch(o -> o.getId().equals(opcion.getId())))
                .map(v -> new AsistenciaService.VotanteGanador(v.getUsuario(), v.getNombreExterno()))
                .toList();
        asistenciaService.registrarDesdeVotacion(convocatoria, ganadores, votacion.getGrupo().getMiembros(), votacion.getCreadoPor());

        votacion.setEstado(EstadoVotacion.RESUELTA);
        votacion.setOpcionGanadora(opcion);
        votacion.setConvocatoria(convocatoria);
        if (votacion.getFechaCierre() == null) votacion.setFechaCierre(now);
        votacionRepository.save(votacion);
    }

    // ── Apoyo ───────────────────────────────────────────────────────────

    /** Opciones con el máximo de votos (al menos uno); varias si hay empate. */
    static List<VotacionOpcion> ganadoras(VotacionHorario votacion, List<VotacionVotante> votantes) {
        Map<Long, Integer> conteo = conteo(votantes);
        int max = conteo.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        if (max == 0) return List.of();
        return votacion.getOpciones().stream()
                .filter(o -> conteo.getOrDefault(o.getId(), 0) == max)
                .toList();
    }

    private static Map<Long, Integer> conteo(List<VotacionVotante> votantes) {
        Map<Long, Integer> conteo = new HashMap<>();
        for (VotacionVotante v : votantes) {
            for (VotacionOpcion o : v.getOpciones()) {
                conteo.merge(o.getId(), 1, Integer::sum);
            }
        }
        return conteo;
    }

    private VotacionHorario cargar(Long id) {
        return votacionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Votación no encontrada"));
    }

    private VotacionHorario cargarPorToken(String token) {
        return votacionRepository.findByToken(token)
                .orElseThrow(() -> new NotFoundException("Este enlace de votación no existe."));
    }

    private boolean esCreador(VotacionHorario v, Long userId) {
        return userId != null && v.getCreadoPor().getId().equals(userId);
    }

    private boolean esMiembro(VotacionHorario v, Long userId) {
        return userId != null && v.getGrupo().getMiembros().stream().anyMatch(u -> u.getId().equals(userId));
    }

    private boolean puedeGestionar(VotacionHorario v, Long userId) {
        if (userId == null) return false;
        return esCreador(v, userId)
                || securityService.isSuperAdmin()
                || grupoJugadorRepository.existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(v.getGrupo().getId(), userId, ROLES_ORGANIZA);
    }

    private boolean puedeVer(VotacionHorario v, Long userId) {
        return esMiembro(v, userId) || puedeGestionar(v, userId)
                || votanteRepository.existsByVotacionIdAndUsuarioId(v.getId(), userId);
    }

    private void assertPuedeGestionar(VotacionHorario v, Long userId) {
        if (!puedeGestionar(v, userId)) {
            throw new ForbiddenException("Solo quien organiza la votación puede hacer esto.");
        }
    }

    private static Long usuarioActualOpcional() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof UserDetailsImpl user) {
            return user.getId();
        }
        return null;
    }

    private VotacionResponse toResponse(VotacionHorario v, Long userId, boolean publica) {
        LocalDateTime now = LocalDateTime.now();
        List<VotacionVotante> votantes = votanteRepository.findByVotacionIdOrderByFechaVotoAsc(v.getId());
        Map<Long, Integer> conteo = conteo(votantes);
        boolean gestiona = !publica && puedeGestionar(v, userId);

        List<VotacionResponse.Opcion> opciones = v.getOpciones().stream()
                .map(o -> VotacionResponse.Opcion.builder()
                        .id(o.getId())
                        .fechaHora(o.getFechaHora())
                        .votos(conteo.getOrDefault(o.getId(), 0))
                        .votantes(publica ? List.of() : votantes.stream()
                                .filter(vt -> vt.getOpciones().contains(o))
                                .map(VotacionVotante::nombreVisible)
                                .toList())
                        .vencida(ConvocatoriaScheduleHelper.isEventScheduleInPast(o.getFechaHora(), now))
                        .build())
                .toList();

        List<Long> misOpciones = userId == null ? List.of() : votantes.stream()
                .filter(vt -> vt.getUsuario() != null && vt.getUsuario().getId().equals(userId))
                .findFirst()
                .map(vt -> vt.getOpciones().stream().map(VotacionOpcion::getId).sorted().toList())
                .orElse(List.of());

        boolean abierta = v.getEstado() == EstadoVotacion.ABIERTA
                && (v.getCierraEn() == null || v.getCierraEn().isAfter(now));

        return VotacionResponse.builder()
                .id(v.getId())
                .token(gestiona ? v.getToken() : null)
                .titulo(v.getTitulo())
                .deporteId(v.getDeporte().getId())
                .deporteNombre(v.getDeporte().getNombre())
                .lugar(v.getLugar())
                .cupoMaximo(v.getCupoMaximo())
                .duracionMinutos(v.getDuracionMinutos())
                .horasLimiteAntes(v.getHorasLimiteAntes())
                .grupoId(v.getGrupo().getId())
                .grupoNombre(v.getGrupo().getNombre())
                .creadoPorId(v.getCreadoPor().getId())
                .creadoPorNombre(v.getCreadoPor().getNombre())
                .estado(v.getEstado())
                .modoCierre(v.getModoCierre())
                .cierraEn(v.getCierraEn())
                .fechaCreacion(v.getFechaCreacion())
                .fechaCierre(v.getFechaCierre())
                .opciones(opciones)
                .ganadoraIds(ganadoras(v, votantes).stream().map(VotacionOpcion::getId).toList())
                .opcionGanadoraId(v.getOpcionGanadora() != null ? v.getOpcionGanadora().getId() : null)
                .convocatoriaId(v.getConvocatoria() != null ? v.getConvocatoria().getId() : null)
                .totalVotantes(votantes.size())
                .misOpciones(misOpciones)
                .yaVote(!misOpciones.isEmpty())
                .puedeGestionar(gestiona)
                .puedeVotar(abierta && (publica || esMiembro(v, userId) || esCreador(v, userId)))
                .build();
    }
}
