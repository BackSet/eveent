package com.event.backend.service;

import com.event.backend.dto.convocatoria.ConvocatoriaRequest;
import com.event.backend.dto.convocatoria.ConvocatoriaResponse;
import com.event.backend.exception.BusinessException;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.Deporte;
import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.EstadoConvocatoria;
import com.event.backend.model.Grupo;
import com.event.backend.model.ModoFormacion;
import com.event.backend.model.RolGrupo;
import com.event.backend.model.TipoInvitacion;
import com.event.backend.model.Usuario;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.repository.DeporteRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.repository.GrupoJugadorRepository;
import com.event.backend.security.SecurityService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class ConvocatoriaService {

    private final ConvocatoriaRepository convocatoriaRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final DeporteRepository deporteRepository;
    private final GrupoRepository grupoRepository;
    private final SecurityService securityService;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final ConvocatoriaGrupoEquipoService convocatoriaGrupoEquipoService;
    private final GrupoJugadorRepository grupoJugadorRepository;
    private final com.event.backend.repository.InvitacionRepository invitacionRepository;
    private final ReglaService reglaService;
    private final AvisoService avisoService;
    private final CajaService cajaService;
    private final RetoService retoService;
    private final CupoService cupoService;
    private final AsistenciaService asistenciaService;
    private final com.event.backend.repository.UsuarioRepository usuarioRepository;

    private static final DateTimeFormatter FECHA_AVISO =
            DateTimeFormatter.ofPattern("EEEE d 'de' MMMM 'a las' HH:mm", Locale.of("es"));

    public boolean canManageAny() {
        return convocatoriaAccessService.canManageAny();
    }

    @Transactional(readOnly = true)
    public List<ConvocatoriaResponse> findAll() {
        if (!convocatoriaAccessService.canManageAny()) {
            Long userId = securityService.getCurrentUserId();
            return conResumenAsistencias(convocatoriaRepository.findByCreadoPorId(userId).stream()
                    .map(this::toResponse)
                    .toList());
        }
        return conResumenAsistencias(convocatoriaRepository.findAll().stream()
                .filter(c -> convocatoriaAccessService.canView(c, securityService.getCurrentUserId()))
                .map(c -> toResponse(c, true))
                .toList());
    }

    @Transactional(readOnly = true)
    public List<ConvocatoriaResponse> findAllVisible() {
        Long userId = securityService.getCurrentUserId();
        // Los borradores solo los ve quien los creó: un jugador-organizador necesita ver los suyos.
        java.util.stream.Stream<Convocatoria> propiosBorradores = convocatoriaRepository.findByCreadoPorId(userId).stream()
                .filter(c -> c.getEstado() == EstadoConvocatoria.BORRADOR);
        java.util.stream.Stream<Convocatoria> visibles = convocatoriaRepository.findByEstadoNot(EstadoConvocatoria.BORRADOR).stream()
                .filter(c -> convocatoriaAccessService.canView(c, userId));
        return conResumenAsistencias(java.util.stream.Stream.concat(propiosBorradores, visibles)
                .map(c -> toResponse(c, true))
                .toList());
    }

    @Transactional(readOnly = true)
    public List<ConvocatoriaResponse> findByEstado(EstadoConvocatoria estado) {
        Long userId = securityService.getCurrentUserId();

        return conResumenAsistencias(convocatoriaRepository.findByEstado(estado).stream()
                .filter(c -> convocatoriaAccessService.canView(c, userId))
                .map(c -> toResponse(c, true))
                .toList());
    }

    @Transactional(readOnly = true)
    public List<ConvocatoriaResponse> findByCreador(Long usuarioId) {
        return conResumenAsistencias(convocatoriaRepository.findByCreadoPorId(usuarioId).stream()
                .map(this::toResponse)
                .toList());
    }

    @Transactional(readOnly = true)
    public ConvocatoriaResponse findById(Long id) {
        Convocatoria convocatoria = convocatoriaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));
        Long userId = securityService.getCurrentUserId();
        convocatoriaAccessService.assertCanView(convocatoria, userId);
        return conResumenAsistencias(List.of(conRivales(convocatoria, toResponse(convocatoria, true)))).get(0);
    }

    public ConvocatoriaResponse create(ConvocatoriaRequest request) {
        Usuario creador = securityService.getCurrentUser();
        Deporte deporte = deporteRepository.findById(request.getDeporteId())
                .orElseThrow(() -> new NotFoundException("Deporte no encontrado con id: " + request.getDeporteId()));

        validateSchedule(request, null);

        EstadoConvocatoria estado = request.getEstado() != null ? request.getEstado() : EstadoConvocatoria.BORRADOR;
        LocalDateTime fechaApertura = request.getFechaAperturaInscripcion();
        if (estado == EstadoConvocatoria.ABIERTA && fechaApertura == null) {
            fechaApertura = LocalDateTime.now();
        }

        ModoFormacion modoFormacion = request.getModoFormacion() != null
                ? request.getModoFormacion()
                : ModoFormacion.BALANCEADO;
        TipoInvitacion tipoInvitacion = normalizarTipo(request.getTipoInvitacion() != null
                ? request.getTipoInvitacion()
                : TipoInvitacion.ABIERTA, modoFormacion);
        validateModoFormacionRequest(modoFormacion, request);
        assertCanCreateConvocatoria(request, tipoInvitacion, modoFormacion);
        Grupo grupo = resolveGrupoForTipo(tipoInvitacion, modoFormacion, request.getGrupoId());

        Convocatoria convocatoria = Convocatoria.builder()
                .titulo(request.getTitulo())
                .descripcion(request.getDescripcion())
                .deporte(deporte)
                .fechaHora(request.getFechaHora())
                .fechaHoraFin(request.getFechaHoraFin())
                .duracionEstimadaMinutos(request.getDuracionEstimadaMinutos() != null ? request.getDuracionEstimadaMinutos() : 60)
                .lugar(request.getLugar())
                .creadoPor(creador)
                .estado(estado)
                .cupoMaximo(request.getCupoMaximo() != null ? request.getCupoMaximo() : 0)
                .categoria(request.getCategoria())
                .fechaAperturaInscripcion(fechaApertura)
                .fechaLimiteInscripcion(request.getFechaLimiteInscripcion())
                .manejoExcedente(request.getManejoExcedente() != null ? request.getManejoExcedente() : "LISTA_ESPERA")
                .tipoInvitacion(tipoInvitacion)
                .modoFormacion(modoFormacion)
                .grupo(grupo)
                .build();

        if (convocatoria.getFechaHoraFin() == null && convocatoria.getDuracionEstimadaMinutos() != null && convocatoria.getFechaHora() != null) {
            convocatoria.setFechaHoraFin(convocatoria.getFechaHora().plusMinutes(convocatoria.getDuracionEstimadaMinutos()));
        }

        convocatoria = convocatoriaRepository.save(convocatoria);
        if (modoFormacion == ModoFormacion.EQUIPOS_POR_GRUPO) {
            retoService.elegirGrupos(convocatoria, request.getGrupoEquipoIds());
        } else if (grupo != null) {
            asistenciaService.invitar(convocatoria, grupo.getMiembros());
        }
        if (request.getInvitadoIds() != null && !request.getInvitadoIds().isEmpty()) {
            asistenciaService.invitar(convocatoria, usuarioRepository.findAllById(request.getInvitadoIds()));
        }
        if (request.getReglas() != null) {
            reglaService.guardarDeConvocatoria(convocatoria, request.getReglas());
        }
        return conRivales(convocatoria, toResponse(convocatoria, true));
    }

    public ConvocatoriaResponse update(Long id, ConvocatoriaRequest request) {
        Convocatoria convocatoria = convocatoriaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));

        if (!convocatoriaAccessService.canEdit(convocatoria, securityService.getCurrentUserId())) {
            throw new ForbiddenException("No tienes permiso para editar esta convocatoria");
        }

        ConvocatoriaScheduleHelper.assertConvocatoriaEditable(convocatoria);

        validateSchedule(request, convocatoria);
        assertCanUseGruposEnUpdate(convocatoria, request);

        LocalDateTime fechaAnterior = convocatoria.getFechaHora();
        String lugarAnterior = convocatoria.getLugar();
        boolean eraPorGrupos = CupoService.porGrupos(convocatoria);
        Integer cupoAnterior = convocatoria.getCupoMaximo();
        Long grupoAnterior = convocatoria.getGrupo() != null ? convocatoria.getGrupo().getId() : null;

        if (request.getTitulo() != null) convocatoria.setTitulo(request.getTitulo());
        if (request.getDescripcion() != null) convocatoria.setDescripcion(request.getDescripcion());
        if (request.getFechaHora() != null) convocatoria.setFechaHora(request.getFechaHora());
        if (request.getFechaHoraFin() != null) convocatoria.setFechaHoraFin(request.getFechaHoraFin());
        if (request.getDuracionEstimadaMinutos() != null) convocatoria.setDuracionEstimadaMinutos(request.getDuracionEstimadaMinutos());
        if (request.getFechaHoraFin() == null && (request.getFechaHora() != null || request.getDuracionEstimadaMinutos() != null)
                && convocatoria.getFechaHora() != null && convocatoria.getDuracionEstimadaMinutos() != null) {
            // La hora de fin se mueve con el partido; si no, terminaría a la hora de antes.
            convocatoria.setFechaHoraFin(convocatoria.getFechaHora().plusMinutes(convocatoria.getDuracionEstimadaMinutos()));
        }
        if (request.getLugar() != null) convocatoria.setLugar(request.getLugar());
        if (request.getCupoMaximo() != null) convocatoria.setCupoMaximo(request.getCupoMaximo());
        if (request.getCategoria() != null) convocatoria.setCategoria(request.getCategoria());
        if (request.getFechaAperturaInscripcion() != null) convocatoria.setFechaAperturaInscripcion(request.getFechaAperturaInscripcion());
        if (request.getFechaLimiteInscripcion() != null) convocatoria.setFechaLimiteInscripcion(request.getFechaLimiteInscripcion());
        else if (Boolean.TRUE.equals(request.getSinFechaLimite())) convocatoria.setFechaLimiteInscripcion(null);
        if (request.getManejoExcedente() != null) convocatoria.setManejoExcedente(request.getManejoExcedente());
        if (request.getModoFormacion() != null) convocatoria.setModoFormacion(request.getModoFormacion());

        if (request.getDeporteId() != null && (convocatoria.getDeporte() == null || !request.getDeporteId().equals(convocatoria.getDeporte().getId()))) {
            Deporte deporte = deporteRepository.findById(request.getDeporteId())
                    .orElseThrow(() -> new NotFoundException("Deporte no encontrado con id: " + request.getDeporteId()));
            convocatoria.setDeporte(deporte);
        }

        if (request.getTipoInvitacion() != null) {
            TipoInvitacion tipo = normalizarTipo(request.getTipoInvitacion(), convocatoria.getModoFormacion());
            convocatoria.setTipoInvitacion(tipo);
            convocatoria.setGrupo(resolveGrupoForTipo(tipo, convocatoria.getModoFormacion(), request.getGrupoId()));
        } else if (request.getGrupoId() != null) {
            convocatoria.setGrupo(grupoRepository.findById(request.getGrupoId())
                    .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + request.getGrupoId())));
        }

        convocatoria = convocatoriaRepository.save(convocatoria);
        boolean porGrupos = CupoService.porGrupos(convocatoria);
        if (porGrupos != eraPorGrupos) retoService.quitarEquipos(convocatoria);
        Grupo grupo = convocatoria.getGrupo();
        if (porGrupos && (!eraPorGrupos || request.getGrupoEquipoIds() != null)) {
            retoService.elegirGrupos(convocatoria, request.getGrupoEquipoIds());
        } else if (grupo != null && !grupo.getId().equals(grupoAnterior)) {
            asistenciaService.invitar(convocatoria, grupo.getMiembros());
        }
        if (porGrupos != eraPorGrupos || !java.util.Objects.equals(cupoAnterior, convocatoria.getCupoMaximo())) {
            cupoService.recolocar(convocatoria);
        }
        if (request.getReglas() != null) {
            reglaService.guardarDeConvocatoria(convocatoria, request.getReglas());
        }
        avisarCambios(convocatoria, fechaAnterior, lugarAnterior);
        return conRivales(convocatoria, toResponse(convocatoria, true));
    }

    /** Si un partido ya publicado cambia de hora o de lugar, quien va tiene que enterarse. */
    private void avisarCambios(Convocatoria c, LocalDateTime fechaAnterior, String lugarAnterior) {
        if (c.getEstado() != EstadoConvocatoria.ABIERTA) return;
        List<String> cambios = new java.util.ArrayList<>();
        if (fechaAnterior != null && c.getFechaHora() != null
                && !fechaAnterior.truncatedTo(ChronoUnit.MINUTES).equals(c.getFechaHora().truncatedTo(ChronoUnit.MINUTES))) {
            cambios.add("Cambió la hora: ahora es el " + FECHA_AVISO.format(c.getFechaHora()) + ".");
        }
        String antes = lugarAnterior == null ? "" : lugarAnterior.trim();
        String ahora = c.getLugar() == null ? "" : c.getLugar().trim();
        if (!antes.equalsIgnoreCase(ahora)) {
            cambios.add(ahora.isEmpty() ? "El lugar queda por confirmar." : "El lugar es ahora: " + ahora + ".");
        }
        if (!cambios.isEmpty()) {
            avisoService.avisarCambio(c, String.join(" ", cambios));
        }
    }

    public ConvocatoriaResponse abrir(Long id) {
        Convocatoria convocatoria = convocatoriaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));

        if (!convocatoriaAccessService.canPublish(convocatoria, securityService.getCurrentUserId())) {
            throw new ForbiddenException("No tienes permiso para abrir esta convocatoria");
        }

        if (convocatoria.getEstado() != EstadoConvocatoria.BORRADOR) {
            throw new BusinessException("Solo se pueden abrir convocatorias en estado BORRADOR");
        }

        LocalDateTime now = LocalDateTime.now();
        ConvocatoriaScheduleHelper.assertEventNotInPastForPublish(convocatoria.getFechaHora(), now);

        convocatoria.setEstado(EstadoConvocatoria.ABIERTA);
        if (convocatoria.getFechaAperturaInscripcion() == null) {
            convocatoria.setFechaAperturaInscripcion(LocalDateTime.now());
        }
        convocatoria = convocatoriaRepository.save(convocatoria);
        log.info("Convocatoria {} → ABIERTA", id);
        return toResponse(convocatoria);
    }

    public ConvocatoriaResponse cancelar(Long id) {
        Convocatoria convocatoria = convocatoriaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));

        if (!convocatoriaAccessService.canCancel(convocatoria, securityService.getCurrentUserId())) {
            throw new ForbiddenException("No tienes permiso para cancelar esta convocatoria");
        }

        ConvocatoriaScheduleHelper.assertConvocatoriaCancellable(convocatoria);

        convocatoria.setEstado(EstadoConvocatoria.CANCELADA);
        convocatoria = convocatoriaRepository.save(convocatoria);
        log.info("Convocatoria {} → CANCELADA", id);
        return toResponse(convocatoria);
    }

    public void delete(Long id) {
        Convocatoria convocatoria = convocatoriaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));

        if (!convocatoriaAccessService.canDelete(convocatoria, securityService.getCurrentUserId())) {
            throw new ForbiddenException("No tienes permiso para eliminar esta convocatoria");
        }

        ConvocatoriaScheduleHelper.assertConvocatoriaDeletable(convocatoria);

        cajaService.alEliminarPartido(id);
        invitacionRepository.desvincularAsistencias(id);
        invitacionRepository.deleteByConvocatoriaId(id);
        convocatoriaRepository.deleteById(id);
    }

    private void validateSchedule(ConvocatoriaRequest request, Convocatoria existing) {
        LocalDateTime eventTime = request.getFechaHora() != null
                ? request.getFechaHora()
                : (existing != null ? existing.getFechaHora() : null);

        if (eventTime != null && request.getFechaHora() != null) {
            ConvocatoriaScheduleHelper.assertScheduleAllowed(eventTime, LocalDateTime.now());
        }

        if (request.getFechaLimiteInscripcion() != null && eventTime != null) {
            LocalDateTime limite = request.getFechaLimiteInscripcion();
            LocalDateTime now = LocalDateTime.now();
            if (!limite.isAfter(now)) {
                throw new BusinessException("El cierre de inscripciones debe ser en el futuro.");
            }
            if (!limite.isBefore(eventTime)) {
                throw new BusinessException("El cierre de inscripciones debe ser anterior al inicio del evento.");
            }
        }
    }

    /** Un partido privado entre grupos es solo para la gente de esos grupos. */
    private static TipoInvitacion normalizarTipo(TipoInvitacion tipo, ModoFormacion modo) {
        return modo == ModoFormacion.EQUIPOS_POR_GRUPO && tipo == TipoInvitacion.MANUAL ? TipoInvitacion.GRUPO : tipo;
    }

    /** Un partido público puede ser de un grupo: entra cualquiera, pero su gente tiene prioridad. */
    private Grupo resolveGrupoForTipo(TipoInvitacion tipo, ModoFormacion modo, Long grupoId) {
        if (tipo == TipoInvitacion.MANUAL || modo == ModoFormacion.EQUIPOS_POR_GRUPO) {
            return null;
        }
        if (grupoId == null) {
            if (tipo == TipoInvitacion.ABIERTA) return null;
            throw new BusinessException("Debes seleccionar un grupo para convocatorias restringidas por grupo.");
        }
        return grupoRepository.findById(grupoId)
                .orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + grupoId));
    }

    private void validateModoFormacionRequest(ModoFormacion modoFormacion, ConvocatoriaRequest request) {
        if (modoFormacion != ModoFormacion.EQUIPOS_POR_GRUPO) {
            return;
        }
        if (request.getGrupoEquipoIds() == null || request.getGrupoEquipoIds().stream().allMatch(java.util.Objects::isNull)) {
            throw new BusinessException("Elige el grupo que juega.");
        }
    }

    private void assertCanCreateConvocatoria(
            ConvocatoriaRequest request,
            TipoInvitacion tipoInvitacion,
            ModoFormacion modoFormacion
    ) {
        List<Long> grupoIds = gruposReferenciados(request, tipoInvitacion, modoFormacion);
        if (grupoIds.isEmpty()) {
            if (securityService.isSuperAdmin() || securityService.hasAuthority("crear_convocatorias")) {
                return;
            }
            throw new ForbiddenException("No tienes permiso para crear convocatorias.");
        }
        // Un evento dirigido a grupos solo lo crea quien organiza esos grupos (o un gestor global).
        convocatoriaAccessService.assertCanUseGrupos(grupoIds);
    }

    /**
     * Solo valida el grupo si cambia: mantener el que ya tiene no requiere organizarlo.
     * Los de un partido entre grupos los comprueba RetoService, porque al rival solo se le pregunta.
     */
    private void assertCanUseGruposEnUpdate(Convocatoria convocatoria, ConvocatoriaRequest request) {
        List<Long> nuevos = new java.util.ArrayList<>();
        Long grupoActualId = convocatoria.getGrupo() != null ? convocatoria.getGrupo().getId() : null;
        if (request.getGrupoId() != null && !request.getGrupoId().equals(grupoActualId)) {
            nuevos.add(request.getGrupoId());
        }
        convocatoriaAccessService.assertCanUseGrupos(nuevos);
    }

    private List<Long> gruposReferenciados(
            ConvocatoriaRequest request,
            TipoInvitacion tipoInvitacion,
            ModoFormacion modoFormacion
    ) {
        List<Long> grupoIds = new java.util.ArrayList<>();
        if (tipoInvitacion != TipoInvitacion.MANUAL && modoFormacion != ModoFormacion.EQUIPOS_POR_GRUPO && request.getGrupoId() != null) {
            grupoIds.add(request.getGrupoId());
        }
        if (modoFormacion == ModoFormacion.EQUIPOS_POR_GRUPO && request.getGrupoEquipoIds() != null) {
            grupoIds.addAll(request.getGrupoEquipoIds());
        }
        return grupoIds.stream().filter(java.util.Objects::nonNull).distinct().toList();
    }

    /** Añade cuántos van y la respuesta de quien consulta con dos consultas para toda la lista. */
    private List<ConvocatoriaResponse> conResumenAsistencias(List<ConvocatoriaResponse> responses) {
        if (responses.isEmpty()) {
            return responses;
        }
        List<Long> ids = responses.stream().map(ConvocatoriaResponse::getId).toList();

        Map<Long, Long> confirmados = new HashMap<>();
        for (Object[] fila : asistenciaRepository.countByConvocatoriaIdsAndEstado(ids, EstadoAsistencia.ASISTIRE)) {
            confirmados.put((Long) fila[0], (Long) fila[1]);
        }
        Map<Long, Object[]> respuestas = new HashMap<>();
        for (Object[] fila : asistenciaRepository.findRespuestasDeUsuario(ids, securityService.getCurrentUserId())) {
            respuestas.put((Long) fila[0], fila);
        }

        for (ConvocatoriaResponse response : responses) {
            response.setConfirmados(confirmados.getOrDefault(response.getId(), 0L));
            Object[] respuesta = respuestas.get(response.getId());
            if (respuesta != null) {
                response.setMiAsistenciaId((Long) respuesta[1]);
                response.setMiEstado((EstadoAsistencia) respuesta[2]);
            }
        }
        reglaService.conMinutosAntes(responses);
        return responses;
    }

    private ConvocatoriaResponse toResponse(Convocatoria c) {
        return toResponse(c, false);
    }

    private ConvocatoriaResponse conRivales(Convocatoria c, ConvocatoriaResponse response) {
        if (Boolean.TRUE.equals(response.getFaltaRival())) response.setRivalesPendientes(retoService.rivalesPendientes(c.getId()));
        return response;
    }

    private ConvocatoriaResponse toResponse(Convocatoria c, boolean includeAccess) {
        List<com.event.backend.dto.convocatoria.ConvocatoriaGrupoEquipoResponse> gruposEquipo =
                convocatoriaGrupoEquipoService.findResponsesByConvocatoriaId(c.getId());
        ConvocatoriaResponse.ConvocatoriaResponseBuilder builder = ConvocatoriaResponse.builder()
                .id(c.getId())
                .titulo(c.getTitulo())
                .descripcion(c.getDescripcion())
                .deporteId(c.getDeporte() != null ? c.getDeporte().getId() : null)
                .deporteNombre(c.getDeporte() != null ? c.getDeporte().getNombre() : "Sin deporte")
                .fechaHora(c.getFechaHora())
                .fechaHoraFin(c.getFechaHoraFin())
                .duracionEstimadaMinutos(c.getDuracionEstimadaMinutos())
                .lugar(c.getLugar())
                .creadoPorId(c.getCreadoPor().getId())
                .creadoPorNombre(c.getCreadoPor().getNombre())
                .estado(c.getEstado())
                .fechaCreacion(c.getFechaCreacion())
                .cupoMaximo(c.getCupoMaximo())
                .categoria(c.getCategoria())
                .fechaAperturaInscripcion(c.getFechaAperturaInscripcion())
                .fechaLimiteInscripcion(c.getFechaLimiteInscripcion())
                .manejoExcedente(c.getManejoExcedente())
                .configuracionRecurrenteId(c.getConfiguracionRecurrente() != null ? c.getConfiguracionRecurrente().getId() : null)
                .deporteEsPorEquipos(c.getDeporte() != null ? c.getDeporte().getEsPorEquipos() : true)
                .tipoInvitacion(c.getTipoInvitacion() != null ? c.getTipoInvitacion() : TipoInvitacion.ABIERTA)
                .modoFormacion(c.getModoFormacion() != null ? c.getModoFormacion() : ModoFormacion.BALANCEADO)
                .grupoId(c.getGrupo() != null ? c.getGrupo().getId() : null)
                .grupoNombre(c.getGrupo() != null ? c.getGrupo().getNombre() : null)
                .gruposEquipo(gruposEquipo)
                .faltaRival(CupoService.porGrupos(c) && gruposEquipo.size() < 2);

        LocalDateTime now = LocalDateTime.now();
        boolean fechaPasada = ConvocatoriaScheduleHelper.isDraftEventDatePassed(c, now);
        builder.fechaEventoPasada(fechaPasada)
                .puedePublicarse(ConvocatoriaScheduleHelper.canPublishDraft(c, now))
                .inscripcionCerrada(ConvocatoriaScheduleHelper.isInscripcionCerrada(c, now));

        if (includeAccess) {
            Long userId = securityService.getCurrentUserId();
            builder.puedeVer(convocatoriaAccessService.canView(c, userId))
                    .puedeGestionar(convocatoriaAccessService.canEdit(c, userId))
                    .puedeInscribirse(convocatoriaAccessService.canSelfRegister(c, userId));
        }

        return builder.build();
    }
}
