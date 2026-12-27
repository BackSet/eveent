package com.event.backend.service;

import com.event.backend.dto.asistencia.AsistenciaRequest;
import com.event.backend.dto.asistencia.AsistenciaResponse;
import com.event.backend.dto.asistencia.AsistenciaUpdateRequest;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.*;
import com.event.backend.repository.*;
import com.event.backend.security.SecurityService;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional
public class AsistenciaService {

    private final AsistenciaRepository asistenciaRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final UsuarioRepository usuarioRepository;
    private final PosicionesDeporteRepository posicionRepository;
    private final BandoConvocatoriaRepository bandoRepository;
    private final SecurityService securityService;
    private final AsistenciaMapper asistenciaMapper;
    private final UsuarioPosicionRepository usuarioPosicionRepository;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final AutoAceptacionService autoAceptacionService;
    private final CupoService cupoService;
    private final ConvocatoriaGrupoEquipoRepository convocatoriaGrupoEquipoRepository;
    private final ReglaPosicionEquipoRepository reglaPosicionEquipoRepository;

    @Transactional(readOnly = true)
    public List<AsistenciaResponse> findByConvocatoriaId(Long convocatoriaId) {
        Convocatoria convocatoria = convocatoriaRepository.findById(convocatoriaId)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + convocatoriaId));
        convocatoriaAccessService.assertCanView(convocatoria, securityService.getCurrentUserId());

        List<Asistencia> asistencias = asistenciaRepository.findByConvocatoriaId(convocatoriaId);
        List<AsistenciaResponse> responses = asistencias.stream()
                .map(asistenciaMapper::toResponse)
                .collect(Collectors.toList());
        Long currentUserId = securityService.getCurrentUserId();
        boolean gestiona = convocatoriaAccessService.canManageAttendance(convocatoria, currentUserId);
        for (int i = 0; i < asistencias.size(); i++) {
            Asistencia a = asistencias.get(i);
            AsistenciaResponse res = responses.get(i);
            res.setViaEnlace(a.getInvitacion() != null);
            boolean esAnfitrion = a.getInvitadoPor() != null && a.getInvitadoPor().getId().equals(currentUserId);
            if (gestiona || esAnfitrion) {
                res.setTelefonoExterno(a.getTelefonoExterno());
            }
        }
        if (!asistencias.isEmpty()) {
            Convocatoria conv = asistencias.get(0).getConvocatoria();
            Long deporteId = conv.getDeporte() != null ? conv.getDeporte().getId() : null;
            populateUserPositions(responses, deporteId);
        }
        return responses;
    }

    @Transactional(readOnly = true)
    public List<AsistenciaResponse> findByUsuarioId(Long usuarioId) {
        Long idToUse = usuarioId != null ? usuarioId : securityService.getCurrentUserId();
        List<Asistencia> asistencias = asistenciaRepository.findByUsuarioId(idToUse);
        List<AsistenciaResponse> responses = asistencias.stream()
                .map(asistenciaMapper::toResponse)
                .collect(Collectors.toList());
        
        List<UsuarioPosicion> upList = usuarioPosicionRepository.findByUsuarioId(idToUse);
        for (int i = 0; i < asistencias.size(); i++) {
            Asistencia a = asistencias.get(i);
            AsistenciaResponse res = responses.get(i);
            if (res.getPosicionPreferidaNombre() == null && a.getUsuario() != null) {
                Convocatoria conv = a.getConvocatoria();
                Long depId = conv.getDeporte() != null ? conv.getDeporte().getId() : null;
                if (depId != null) {
                    List<UsuarioPosicion> filtered = upList.stream()
                            .filter(up -> up.getPosicion() != null && up.getPosicion().getDeporte() != null && up.getPosicion().getDeporte().getId().equals(depId))
                            .sorted(java.util.Comparator.comparing(UsuarioPosicion::getPrioridad))
                            .toList();
                    if (!filtered.isEmpty()) {
                        res.setPosicionPreferidaNombre(filtered.get(0).getPosicion().getNombre());
                    }
                }
            }
        }
        return responses;
    }

    @Transactional(readOnly = true)
    public AsistenciaResponse findById(Long id) {
        Asistencia asistencia = asistenciaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Asistencia no encontrada con id: " + id));
        AsistenciaResponse response = asistenciaMapper.toResponse(asistencia);
        if (asistencia.getConvocatoria().getDeporte() != null) {
            List<AsistenciaResponse> list = new java.util.ArrayList<>(List.of(response));
            populateUserPositions(list, asistencia.getConvocatoria().getDeporte().getId());
            response = list.get(0);
        }
        return response;
    }

    @Transactional(readOnly = true)
    public AsistenciaResponse findByConvocatoriaAndUsuario(Long convocatoriaId) {
        Long usuarioId = securityService.getCurrentUserId();
        Convocatoria convocatoria = convocatoriaRepository.findById(convocatoriaId)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + convocatoriaId));
        convocatoriaAccessService.assertCanView(convocatoria, usuarioId);

        Asistencia asistencia = asistenciaRepository.findByConvocatoriaIdAndUsuarioId(convocatoriaId, usuarioId)
                .orElseThrow(() -> new NotFoundException("No tienes registro de asistencia para esta convocatoria"));
        AsistenciaResponse response = asistenciaMapper.toResponse(asistencia);
        if (asistencia.getConvocatoria().getDeporte() != null) {
            List<AsistenciaResponse> list = new java.util.ArrayList<>(List.of(response));
            populateUserPositions(list, asistencia.getConvocatoria().getDeporte().getId());
            response = list.get(0);
        }
        return response;
    }

    private void checkSuspension(Usuario usuario) {
        if (usuario != null && usuario.getFechaFinSuspension() != null && usuario.getFechaFinSuspension().isAfter(LocalDateTime.now())) {
            throw new BusinessException("No puedes registrar asistencia ya que te encuentras suspendido hasta " + 
                usuario.getFechaFinSuspension() + " por el siguiente motivo: " + usuario.getMotivoSuspension());
        }
    }

    public AsistenciaResponse create(AsistenciaRequest request) {
        Usuario usuario = securityService.getCurrentUser();
        if (request.getNombreExterno() == null || request.getNombreExterno().trim().isEmpty()) {
            checkSuspension(usuario);
        }
        Convocatoria convocatoria = convocatoriaRepository.findById(request.getConvocatoriaId())
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + request.getConvocatoriaId()));

        ConvocatoriaScheduleHelper.assertConvocatoriaActiveForSideEffects(convocatoria, LocalDateTime.now());

        // Si es un jugador externo (invitado por el usuario actual)
        if (request.getNombreExterno() != null && !request.getNombreExterno().trim().isEmpty()) {
            if (isGroupFormation(convocatoria)) {
                throw new BusinessException("Los invitados externos no pueden confirmar en convocatorias por grupos.");
            }
            boolean isOwnerOrSuperAdmin = convocatoriaAccessService.isOwnerOrSuperAdmin(convocatoria, usuario.getId());
            if (!isOwnerOrSuperAdmin && !hasAuthority("invitar_externos")) {
                throw new ForbiddenException("No tienes permiso para registrar invitados externos.");
            }
            if (!isOwnerOrSuperAdmin) {
                convocatoriaAccessService.assertCanSelfRegister(convocatoria, usuario.getId());
            }
            assertPuedeSumarse(convocatoria, usuario.getId());
            EstadoAsistencia requestedEstado = request.getEstado() != null 
                    ? EstadoAsistencia.valueOf(request.getEstado()) 
                    : EstadoAsistencia.ASISTIRE;

            Asistencia.AsistenciaBuilder builder = Asistencia.builder()
                    .convocatoria(convocatoria)
                    .usuario(null)
                    .nombreExterno(request.getNombreExterno().trim())
                    .invitadoPor(usuario)
                    .estado(requestedEstado)
                    .fechaRespuesta(LocalDateTime.now());

            if (request.getPosicionPreferidaId() != null) {
                PosicionesDeporte posicion = posicionRepository.findById(request.getPosicionPreferidaId())
                        .orElseThrow(() -> new NotFoundException("Posicion no encontrada con id: " + request.getPosicionPreferidaId()));
                builder.posicionPreferida(posicion);
            }

            if (request.getBandoId() != null) {
                BandoConvocatoria bando = bandoRepository.findById(request.getBandoId())
                        .orElseThrow(() -> new NotFoundException("Bando no encontrado con id: " + request.getBandoId()));
                builder.bando(bando);
            }

            Asistencia asistencia = builder.build();
            java.util.List<PosicionesDeporte> selectedPos = new java.util.ArrayList<>();
            if (request.getPosicionesPreferidasIds() != null && !request.getPosicionesPreferidasIds().isEmpty()) {
                List<PosicionesDeporte> found = posicionRepository.findAllById(request.getPosicionesPreferidasIds());
                for (Long id : request.getPosicionesPreferidasIds()) {
                    found.stream().filter(p -> p.getId().equals(id)).findFirst().ifPresent(selectedPos::add);
                }
            }
            if (asistencia.getPosicionPreferida() != null && !selectedPos.contains(asistencia.getPosicionPreferida())) {
                selectedPos.add(asistencia.getPosicionPreferida());
            }
            asistencia.setPosicionesPreferidas(selectedPos);
            if (requestedEstado == EstadoAsistencia.ASISTIRE) cupoService.darPlaza(asistencia);
            asistencia = asistenciaRepository.save(asistencia);
            
            AsistenciaResponse response = asistenciaMapper.toResponse(asistencia);
            if (convocatoria.getDeporte() != null) {
                List<AsistenciaResponse> list = new java.util.ArrayList<>(List.of(response));
                populateUserPositions(list, convocatoria.getDeporte().getId());
                response = list.get(0);
            }
            return response;
        }

        convocatoriaAccessService.assertCanSelfRegister(convocatoria, usuario.getId());

        var existing = asistenciaRepository.findByConvocatoriaIdAndUsuarioId(request.getConvocatoriaId(), usuario.getId());
        if (existing.isPresent()) {
            Asistencia asistencia = existing.get();
            if (request.getEstado() != null) {
                EstadoAsistencia requestedEstado = EstadoAsistencia.valueOf(request.getEstado());
                // Quien ya va o espera conserva su turno aunque vuelva a responder.
                boolean yaEstaba = isAttending(asistencia.getEstado());
                if (requestedEstado == EstadoAsistencia.ASISTIRE) {
                    if (!yaEstaba) {
                        assertPuedeSumarse(convocatoria, usuario.getId());
                        asistencia.setFechaRespuesta(LocalDateTime.now());
                    }
                    if (asistencia.getEstado() != EstadoAsistencia.ASISTIRE) cupoService.darPlaza(asistencia);
                } else {
                    asistencia.setFechaRespuesta(LocalDateTime.now());
                    asistencia = salir(asistencia, requestedEstado);
                }
            }
            
            java.util.List<PosicionesDeporte> selectedPos = new java.util.ArrayList<>();
            if (request.getPosicionesPreferidasIds() != null && !request.getPosicionesPreferidasIds().isEmpty()) {
                List<PosicionesDeporte> found = posicionRepository.findAllById(request.getPosicionesPreferidasIds());
                for (Long id : request.getPosicionesPreferidasIds()) {
                    found.stream().filter(p -> p.getId().equals(id)).findFirst().ifPresent(selectedPos::add);
                }
            }
            asistencia.setPosicionesPreferidas(selectedPos);
            asistencia = asistenciaRepository.save(asistencia);
            
            AsistenciaResponse response = asistenciaMapper.toResponse(asistencia);
            if (asistencia.getConvocatoria().getDeporte() != null) {
                List<AsistenciaResponse> list = new java.util.ArrayList<>(List.of(response));
                populateUserPositions(list, asistencia.getConvocatoria().getDeporte().getId());
                response = list.get(0);
            }
            return response;
        }

        EstadoAsistencia requestedEstado = request.getEstado() != null ? EstadoAsistencia.valueOf(request.getEstado()) : EstadoAsistencia.PENDIENTE;
        if (request.getEstado() == null
                && autoAceptacionService.shouldAutoAcceptOnSelfRegister(usuario, convocatoria, requestedEstado)) {
            requestedEstado = EstadoAsistencia.ASISTIRE;
        }
        if (isAttending(requestedEstado)) {
            assertPuedeSumarse(convocatoria, usuario.getId());
        }

        Asistencia.AsistenciaBuilder builder = Asistencia.builder()
                .convocatoria(convocatoria)
                .usuario(usuario)
                .estado(requestedEstado);

        if (request.getPosicionPreferidaId() != null) {
            PosicionesDeporte posicion = posicionRepository.findById(request.getPosicionPreferidaId())
                    .orElseThrow(() -> new NotFoundException("Posicion no encontrada con id: " + request.getPosicionPreferidaId()));
            builder.posicionPreferida(posicion);
        }

        if (request.getBandoId() != null) {
            BandoConvocatoria bando = bandoRepository.findById(request.getBandoId())
                    .orElseThrow(() -> new NotFoundException("Bando no encontrado con id: " + request.getBandoId()));
            builder.bando(bando);
        }

        Asistencia asistencia = builder.build();
        java.util.List<PosicionesDeporte> selectedPos = new java.util.ArrayList<>();
        if (request.getPosicionesPreferidasIds() != null && !request.getPosicionesPreferidasIds().isEmpty()) {
            List<PosicionesDeporte> found = posicionRepository.findAllById(request.getPosicionesPreferidasIds());
            for (Long id : request.getPosicionesPreferidasIds()) {
                found.stream().filter(p -> p.getId().equals(id)).findFirst().ifPresent(selectedPos::add);
            }
        }
        if (asistencia.getPosicionPreferida() != null && !selectedPos.contains(asistencia.getPosicionPreferida())) {
            selectedPos.add(asistencia.getPosicionPreferida());
        }
        asistencia.setPosicionesPreferidas(selectedPos);
        if (requestedEstado == EstadoAsistencia.ASISTIRE) {
            asistencia.setFechaRespuesta(LocalDateTime.now());
            cupoService.darPlaza(asistencia);
        }
        if (request.getEstado() == null
                && autoAceptacionService.matches(usuario, convocatoria.getFechaHora(), LocalDateTime.now())) {
            autoAceptacionService.enrichAsistenciaForAutoAccept(asistencia, usuario);
        } else if (request.getEstado() != null
                && EstadoAsistencia.valueOf(request.getEstado()) == EstadoAsistencia.ASISTIRE
                && autoAceptacionService.matches(usuario, convocatoria.getFechaHora(), LocalDateTime.now())) {
            autoAceptacionService.enrichAsistenciaForAutoAccept(asistencia, usuario);
        }
        asistencia = asistenciaRepository.save(asistencia);
        
        AsistenciaResponse response = asistenciaMapper.toResponse(asistencia);
        if (convocatoria.getDeporte() != null) {
            List<AsistenciaResponse> list = new java.util.ArrayList<>(List.of(response));
            populateUserPositions(list, convocatoria.getDeporte().getId());
            response = list.get(0);
        }
        return response;
    }

    private static boolean isAttending(EstadoAsistencia estado) {
        return estado == EstadoAsistencia.ASISTIRE || estado == EstadoAsistencia.LISTA_ESPERA;
    }

    /** Fecha límite de confirmación: aplica a jugadores; quien gestiona la convocatoria puede sumar fuera de plazo. */
    private void assertPuedeSumarse(Convocatoria convocatoria, Long userId) {
        if (convocatoriaAccessService.canManageAttendance(convocatoria, userId)) return;
        ConvocatoriaScheduleHelper.assertInscripcionAbierta(convocatoria, LocalDateTime.now());
    }

    public AsistenciaResponse update(Long id, AsistenciaUpdateRequest request) {
        Asistencia asistencia = asistenciaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Asistencia no encontrada con id: " + id));

        ConvocatoriaScheduleHelper.assertConvocatoriaActiveForSideEffects(
                asistencia.getConvocatoria(), LocalDateTime.now());

        Long currentUserId = securityService.getCurrentUserId();
        boolean isOwner = asistencia.getUsuario() != null && asistencia.getUsuario().getId().equals(currentUserId);
        boolean isHost = asistencia.getInvitadoPor() != null && asistencia.getInvitadoPor().getId().equals(currentUserId);

        if (!isOwner && !isHost
                && !convocatoriaAccessService.canManageAsistencia(asistencia, currentUserId)) {
            throw new ForbiddenException("No tienes permiso para editar esta asistencia");
        }

        if (isOwner) {
            checkSuspension(asistencia.getUsuario());
        }

        EstadoAsistencia oldEstado = asistencia.getEstado();
        EstadoAsistencia newEstado = request.getEstado();

        if (request.getNombreExterno() != null) {
            asistencia.setNombreExterno(request.getNombreExterno().trim().isEmpty() ? null : request.getNombreExterno().trim());
        }

        if (newEstado != null) {
            boolean iba = isAttending(oldEstado);
            if (isAttending(newEstado)) {
                if (!iba) {
                    assertPuedeSumarse(asistencia.getConvocatoria(), currentUserId);
                    asistencia.setFechaRespuesta(LocalDateTime.now());
                }
                boolean pideEspera = newEstado == EstadoAsistencia.LISTA_ESPERA && !isGroupFormation(asistencia.getConvocatoria());
                if (!iba && pideEspera) {
                    asistencia.setEstado(EstadoAsistencia.LISTA_ESPERA);
                } else if (!iba || (oldEstado == EstadoAsistencia.LISTA_ESPERA && newEstado == EstadoAsistencia.ASISTIRE)) {
                    cupoService.darPlaza(asistencia);
                }
            } else if (newEstado != oldEstado) {
                asistencia.setFechaRespuesta(LocalDateTime.now());
                asistencia = salir(asistencia, newEstado);
            }
        }

        if (request.getPosicionPreferidaId() != null) {
            PosicionesDeporte posicion = posicionRepository.findById(request.getPosicionPreferidaId())
                    .orElseThrow(() -> new NotFoundException("Posicion no encontrada con id: " + request.getPosicionPreferidaId()));
            asistencia.setPosicionPreferida(posicion);
            if (!asistencia.getPosicionesPreferidas().contains(posicion)) {
                asistencia.getPosicionesPreferidas().add(posicion);
            }
        }

        if (request.getPosicionesPreferidasIds() != null) {
            java.util.List<PosicionesDeporte> selectedPos = new java.util.ArrayList<>();
            if (!request.getPosicionesPreferidasIds().isEmpty()) {
                List<PosicionesDeporte> found = posicionRepository.findAllById(request.getPosicionesPreferidasIds());
                for (Long posId : request.getPosicionesPreferidasIds()) {
                    found.stream().filter(p -> p.getId().equals(posId)).findFirst().ifPresent(selectedPos::add);
                }
            }
            if (asistencia.getPosicionPreferida() != null && !selectedPos.contains(asistencia.getPosicionPreferida())) {
                selectedPos.add(asistencia.getPosicionPreferida());
            }
            asistencia.setPosicionesPreferidas(selectedPos);
        }

        if (request.getBandoId() != null) {
            if (isGroupFormation(asistencia.getConvocatoria()) && asistencia.getUsuario() != null) {
                cambiarDeEquipo(asistencia, request.getBandoId());
            } else if (request.getBandoId() <= 0) {
                asistencia.setBando(null);
            } else {
                BandoConvocatoria bando = bandoRepository.findById(request.getBandoId())
                        .orElseThrow(() -> new NotFoundException("Bando no encontrado con id: " + request.getBandoId()));
                asistencia.setBando(bando);
            }
        }

        asistencia = asistenciaRepository.save(asistencia);

        AsistenciaResponse response = asistenciaMapper.toResponse(asistencia);
        if (asistencia.getConvocatoria().getDeporte() != null) {
            List<AsistenciaResponse> list = new java.util.ArrayList<>(List.of(response));
            populateUserPositions(list, asistencia.getConvocatoria().getDeporte().getId());
            response = list.get(0);
        }
        return response;
    }

    /** Cada quien juega con su grupo. A la gente de fuera se la puede pasar al otro equipo si queda sitio. */
    private void cambiarDeEquipo(Asistencia asistencia, Long bandoId) {
        Convocatoria convocatoria = asistencia.getConvocatoria();
        Long actual = asistencia.getBando() != null ? asistencia.getBando().getId() : null;
        if (bandoId.equals(actual)) return;
        if (cupoService.equipoPropio(convocatoria, asistencia.getUsuario()) != null) {
            throw new BusinessException("Un jugador no puede quedar en el equipo de otro grupo.");
        }
        BandoConvocatoria destino = convocatoriaGrupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(convocatoria.getId()).stream()
                .map(ConvocatoriaGrupoEquipo::getEquipo)
                .filter(e -> e.getId().equals(bandoId))
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Bando no encontrado con id: " + bandoId));
        if (asistencia.getEstado() != EstadoAsistencia.ASISTIRE) throw new BusinessException("Esta persona no tiene plaza en el partido.");
        if (asistenciaRepository.countByConvocatoriaIdAndBandoIdAndTipoConfirmacion(convocatoria.getId(), bandoId, TipoConfirmacion.TITULAR)
                >= cupoTitularesPorEquipo(convocatoria)) {
            throw new BusinessException("Ese equipo ya está completo.");
        }
        asistencia.setBando(destino);
        asistenciaRepository.save(asistencia);
        cupoService.ocuparPlazaLibre(convocatoria, actual);
    }

    public void delete(Long id) {
        Asistencia asistencia = asistenciaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Asistencia no encontrada con id: " + id));

        ConvocatoriaScheduleHelper.assertConvocatoriaActiveForSideEffects(
                asistencia.getConvocatoria(), LocalDateTime.now());

        Long currentUserId = securityService.getCurrentUserId();
        boolean isOwner = asistencia.getUsuario() != null && asistencia.getUsuario().getId().equals(currentUserId);
        boolean isHost = asistencia.getInvitadoPor() != null && asistencia.getInvitadoPor().getId().equals(currentUserId);

        if (!isOwner && !isHost
                && !convocatoriaAccessService.canManageAsistencia(asistencia, currentUserId)) {
            throw new ForbiddenException("No tienes permiso para eliminar esta asistencia");
        }

        asistenciaRepository.deleteById(id);
        alBorrar(asistencia);
    }

    // ── Invitaciones por enlace ─────────────────────────────────────────

    /**
     * Apunta a un invitado externo (sin cuenta) que llegó por un enlace. Aplica cupo, lista de espera y
     * fecha límite; no exige sesión (lo valida el enlace).
     */
    public Asistencia registrarInvitadoExterno(Invitacion invitacion, String nombre, String telefono, String codigoHash) {
        Convocatoria convocatoria = invitacion.getConvocatoria();
        LocalDateTime now = LocalDateTime.now();
        ConvocatoriaScheduleHelper.assertConvocatoriaActiveForSideEffects(convocatoria, now);
        ConvocatoriaScheduleHelper.assertInscripcionAbierta(convocatoria, now);
        if (convocatoria.getEstado() != EstadoConvocatoria.ABIERTA) {
            throw new BusinessException("Esta convocatoria no está abierta a confirmaciones.");
        }
        if (isGroupFormation(convocatoria)) {
            throw new BusinessException("Esta convocatoria se juega por grupos: para apuntarte necesitas una cuenta.");
        }
        assertQuedaSitio(convocatoria);
        Asistencia asistencia = Asistencia.builder()
                .convocatoria(convocatoria)
                .usuario(null)
                .nombreExterno(nombre)
                .telefonoExterno(telefono)
                .codigoCancelacionHash(codigoHash)
                .invitadoPor(invitacion.getCreadoPor())
                .invitacion(invitacion)
                .fechaRespuesta(now)
                .build();
        cupoService.darPlaza(asistencia);
        return asistenciaRepository.save(asistencia);
    }

    /** El invitado externo cancela su plaza; se promueve la lista de espera. */
    public void cancelarInvitadoExterno(Asistencia asistencia) {
        ConvocatoriaScheduleHelper.assertConvocatoriaActiveForSideEffects(asistencia.getConvocatoria(), LocalDateTime.now());
        asistenciaRepository.delete(asistencia);
        alBorrar(asistencia);
    }

    /**
     * Confirma a un usuario registrado que acepta una invitación. El enlace sustituye la restricción de acceso
     * (abierta / grupo / manual), pero se respetan suspensión, fecha límite, cupo y formación por grupos.
     */
    public AsistenciaResponse confirmarPorInvitacion(Invitacion invitacion, Usuario usuario) {
        Convocatoria convocatoria = invitacion.getConvocatoria();
        LocalDateTime now = LocalDateTime.now();
        checkSuspension(usuario);
        ConvocatoriaScheduleHelper.assertConvocatoriaActiveForSideEffects(convocatoria, now);
        if (convocatoria.getEstado() != EstadoConvocatoria.ABIERTA) {
            throw new BusinessException("Esta convocatoria no está abierta a confirmaciones.");
        }

        Asistencia asistencia = asistenciaRepository
                .findByConvocatoriaIdAndUsuarioId(convocatoria.getId(), usuario.getId())
                .orElse(null);
        if (asistencia != null && isAttending(asistencia.getEstado())) {
            return toResponseWithPositions(asistencia);
        }
        ConvocatoriaScheduleHelper.assertInscripcionAbierta(convocatoria, now);

        if (asistencia == null) {
            asistencia = Asistencia.builder()
                    .convocatoria(convocatoria)
                    .usuario(usuario)
                    .estado(EstadoAsistencia.PENDIENTE)
                    .build();
        }
        if (asistencia.getInvitacion() == null) asistencia.setInvitacion(invitacion);
        if (!isGroupFormation(convocatoria)) assertQuedaSitio(convocatoria);
        asistencia.setFechaRespuesta(now);
        cupoService.darPlaza(asistencia);
        if (autoAceptacionService.matches(usuario, convocatoria.getFechaHora(), now)) {
            autoAceptacionService.enrichAsistenciaForAutoAccept(asistencia, usuario);
        }
        asistencia = asistenciaRepository.save(asistencia);
        return toResponseWithPositions(asistencia);
    }

    /** Por enlace no se entra si está lleno y no hay lista de espera. */
    private void assertQuedaSitio(Convocatoria convocatoria) {
        int cupo = convocatoria.getCupoMaximo() != null ? convocatoria.getCupoMaximo() : 0;
        if (cupo > 0 && !"LISTA_ESPERA".equals(convocatoria.getManejoExcedente())
                && asistenciaRepository.countByConvocatoriaIdAndEstado(convocatoria.getId(), EstadoAsistencia.ASISTIRE) >= cupo) {
            throw new BusinessException("La convocatoria está completa.");
        }
    }

    private AsistenciaResponse toResponseWithPositions(Asistencia asistencia) {
        AsistenciaResponse response = asistenciaMapper.toResponse(asistencia);
        if (asistencia.getConvocatoria().getDeporte() != null) {
            List<AsistenciaResponse> list = new java.util.ArrayList<>(List.of(response));
            populateUserPositions(list, asistencia.getConvocatoria().getDeporte().getId());
            response = list.get(0);
        }
        return response;
    }

    private boolean hasAuthority(String authority) {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return false;
        return auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals(authority));
    }

    // ── Votaciones de horario ───────────────────────────────────────────

    /** Quien votó el horario ganador de una votación: con cuenta ({@code usuario}) o sin ella ({@code nombreExterno}). */
    public record VotanteGanador(Usuario usuario, String nombreExterno) {}

    /**
     * Inscribe a la gente de una votación de horarios recién resuelta en su convocatoria (ya guardada).
     * Quienes votaron el horario elegido quedan confirmados, por orden de voto, hasta llenar el cupo; el resto
     * pasa a lista de espera. Los demás miembros del grupo quedan invitados como pendientes.
     * No usa la sesión: lo puede llamar el cierre automático.
     */
    public void registrarDesdeVotacion(Convocatoria convocatoria, List<VotanteGanador> votantes,
                                       java.util.Collection<Usuario> miembrosGrupo, Usuario organizador) {
        LocalDateTime now = LocalDateTime.now();
        int cupo = convocatoria.getCupoMaximo() != null ? convocatoria.getCupoMaximo() : 0;
        int confirmados = 0;
        Set<Long> inscritos = new java.util.HashSet<>();
        List<Asistencia> nuevas = new java.util.ArrayList<>();

        for (VotanteGanador v : votantes) {
            Usuario usuario = v.usuario();
            if (usuario != null && !inscritos.add(usuario.getId())) continue;
            boolean suspendido = usuario != null && usuario.getFechaFinSuspension() != null
                    && usuario.getFechaFinSuspension().isAfter(now);
            EstadoAsistencia estado;
            if (suspendido) {
                estado = EstadoAsistencia.PENDIENTE;
            } else if (cupo <= 0 || confirmados < cupo) {
                estado = EstadoAsistencia.ASISTIRE;
                confirmados++;
            } else {
                estado = EstadoAsistencia.LISTA_ESPERA;
            }
            nuevas.add(Asistencia.builder()
                    .convocatoria(convocatoria)
                    .usuario(usuario)
                    .nombreExterno(usuario == null ? v.nombreExterno() : null)
                    .invitadoPor(usuario == null ? organizador : null)
                    .estado(estado)
                    .fechaRespuesta(now)
                    .build());
        }

        for (Usuario miembro : miembrosGrupo) {
            if (!inscritos.add(miembro.getId())) continue;
            Asistencia asistencia = Asistencia.builder()
                    .convocatoria(convocatoria)
                    .usuario(miembro)
                    .estado(EstadoAsistencia.PENDIENTE)
                    .build();
            autoAceptacionService.enrichAsistenciaForAutoAccept(asistencia, miembro);
            if (asistencia.getEstado() == EstadoAsistencia.ASISTIRE) {
                if (cupo <= 0 || confirmados < cupo) {
                    confirmados++;
                } else {
                    asistencia.setEstado(EstadoAsistencia.LISTA_ESPERA);
                }
            }
            nuevas.add(asistencia);
        }
        asistenciaRepository.saveAll(nuevas);
    }

    /**
     * Invita a quien todavía no esté en el partido y confirma a quien tenga la disponibilidad automática.
     * Quien llama comprueba los permisos. No usa la sesión: también lo llama el generador de partidos.
     *
     * @return a cuánta gente nueva se ha invitado
     */
    public int invitar(Convocatoria convocatoria, java.util.Collection<Usuario> gente) {
        Set<Long> yaEstan = asistenciaRepository.findByConvocatoriaId(convocatoria.getId()).stream()
                .filter(a -> a.getUsuario() != null)
                .map(a -> a.getUsuario().getId())
                .collect(Collectors.toSet());
        int nuevos = 0;
        for (Usuario usuario : gente) {
            if (!yaEstan.add(usuario.getId())) continue;
            Asistencia asistencia = Asistencia.builder()
                    .convocatoria(convocatoria)
                    .usuario(usuario)
                    .estado(EstadoAsistencia.PENDIENTE)
                    .build();
            autoAceptacionService.enrichAsistenciaForAutoAccept(asistencia, usuario);
            // De una en una: cada plaza que se da cuenta para la siguiente.
            asistenciaRepository.save(asistencia);
            nuevos++;
        }
        return nuevos;
    }

    public List<AsistenciaResponse> bulkInvite(Long convocatoriaId, List<Long> usuarioIds) {
        Convocatoria convocatoria = convocatoriaRepository.findById(convocatoriaId)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada"));

        ConvocatoriaScheduleHelper.assertConvocatoriaActiveForSideEffects(convocatoria, LocalDateTime.now());

        if (!convocatoriaAccessService.canInviteRegisteredPlayers(convocatoria, securityService.getCurrentUserId())) {
            throw new ForbiddenException("No tienes permiso para invitar jugadores a esta convocatoria.");
        }

        if (invitar(convocatoria, usuarioRepository.findAllById(usuarioIds)) == 0) return List.of();

        List<Asistencia> all = asistenciaRepository.findByConvocatoriaId(convocatoriaId);
        List<AsistenciaResponse> responses = all.stream()
                .map(asistenciaMapper::toResponse)
                .collect(Collectors.toList());
        if (!all.isEmpty()) {
            Convocatoria conv = all.get(0).getConvocatoria();
            Long deporteId = conv.getDeporte() != null ? conv.getDeporte().getId() : null;
            populateUserPositions(responses, deporteId);
        }
        return responses;
    }

    public void deleteBulk(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return;
        List<Asistencia> asistencias = asistenciaRepository.findAllById(ids);
        
        if (!asistencias.isEmpty()) {
            ConvocatoriaScheduleHelper.assertConvocatoriaActiveForSideEffects(
                    asistencias.get(0).getConvocatoria(), LocalDateTime.now());
        }
        Long currentUserId = securityService.getCurrentUserId();
        
        for (Asistencia a : asistencias) {
            boolean isOwner = a.getUsuario() != null && a.getUsuario().getId().equals(currentUserId);
            boolean isHost = a.getInvitadoPor() != null && a.getInvitadoPor().getId().equals(currentUserId);
            if (!isOwner && !isHost
                    && !convocatoriaAccessService.canManageAsistencia(a, currentUserId)) {
                throw new ForbiddenException("No tienes permiso para eliminar esta asistencia: " + a.getId());
            }
        }
        
        asistenciaRepository.deleteAll(asistencias);
        
        for (Asistencia a : asistencias) {
            alBorrar(a);
        }
    }

    private boolean isGroupFormation(Convocatoria convocatoria) {
        return convocatoria != null && convocatoria.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO;
    }

    /**
     * Cupo de titulares por equipo en EQUIPOS_POR_GRUPO. Es convocatorias.cupo_maximo (fuente única).
     * Si no hay cupo (0 o nulo) los titulares son ilimitados (todos entran como TITULAR).
     */
    private int cupoTitularesPorEquipo(Convocatoria convocatoria) {
        Integer cupoMaximo = convocatoria != null ? convocatoria.getCupoMaximo() : null;
        return (cupoMaximo != null && cupoMaximo > 0) ? cupoMaximo : Integer.MAX_VALUE;
    }

    /** Deja de ir. Si ocupaba una plaza, entra quien espera. */
    private Asistencia salir(Asistencia asistencia, EstadoAsistencia estado) {
        boolean ocupaba = asistencia.getEstado() == EstadoAsistencia.ASISTIRE;
        Long bandoId = asistencia.getBando() != null ? asistencia.getBando().getId() : null;
        asistencia.setEstado(estado);
        cupoService.dejarEquipo(asistencia);
        asistencia = asistenciaRepository.save(asistencia);
        if (ocupaba) cupoService.ocuparPlazaLibre(asistencia.getConvocatoria(), bandoId);
        return asistencia;
    }

    private void alBorrar(Asistencia asistencia) {
        if (asistencia.getEstado() == EstadoAsistencia.ASISTIRE) {
            cupoService.ocuparPlazaLibre(asistencia.getConvocatoria(), asistencia.getBando() != null ? asistencia.getBando().getId() : null);
        }
    }

    public void populateUserPositions(List<AsistenciaResponse> responses, Long deporteId) {
        if (responses == null || responses.isEmpty() || deporteId == null) return;
        
        List<Long> usuarioIds = responses.stream()
                .filter(res -> res.getUsuarioId() != null && (res.getPosicionesPreferidasNombres() == null || res.getPosicionesPreferidasNombres().isEmpty()))
                .map(AsistenciaResponse::getUsuarioId)
                .distinct()
                .toList();
                
        if (usuarioIds.isEmpty()) return;
        
        List<UsuarioPosicion> upList = usuarioPosicionRepository.findByUsuarioIdIn(usuarioIds);
        
        java.util.Map<Long, List<String>> userPositionsMap = new java.util.HashMap<>();
        java.util.Map<Long, String> userPrimaryPositionMap = new java.util.HashMap<>();
        
        java.util.Map<Long, List<UsuarioPosicion>> upGrouped = upList.stream()
                .filter(up -> up.getPosicion() != null && up.getPosicion().getDeporte() != null && up.getPosicion().getDeporte().getId().equals(deporteId))
                .collect(Collectors.groupingBy(up -> up.getUsuario().getId()));
                
        upGrouped.forEach((userId, positions) -> {
            if (!positions.isEmpty()) {
                positions.sort(java.util.Comparator.comparing(UsuarioPosicion::getPrioridad));
                List<String> posNames = positions.stream().map(up -> up.getPosicion().getNombre()).collect(Collectors.toList());
                userPositionsMap.put(userId, posNames);
                userPrimaryPositionMap.put(userId, positions.get(0).getPosicion().getNombre());
            }
        });
        
        for (AsistenciaResponse res : responses) {
            if (res.getUsuarioId() != null) {
                if (res.getPosicionPreferidaNombre() == null) {
                    res.setPosicionPreferidaNombre(userPrimaryPositionMap.get(res.getUsuarioId()));
                }
                if (res.getPosicionesPreferidasNombres() == null || res.getPosicionesPreferidasNombres().isEmpty()) {
                    res.setPosicionesPreferidasNombres(userPositionsMap.getOrDefault(res.getUsuarioId(), java.util.List.of()));
                }
            }
        }
    }

    public List<AsistenciaResponse> recalcularPosicionesPorEquipo(Long convocatoriaId) {
        Convocatoria convocatoria = convocatoriaRepository.findById(convocatoriaId)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + convocatoriaId));
        if (!convocatoriaAccessService.canManageAttendance(convocatoria, securityService.getCurrentUserId())) {
            throw new ForbiddenException("No tienes permiso para recalcular posiciones de esta convocatoria.");
        }
        if (!isGroupFormation(convocatoria)) {
            throw new BusinessException("El recalculo por posiciones solo aplica a equipos por grupo.");
        }

        List<ConvocatoriaGrupoEquipo> equipos = convocatoriaGrupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(convocatoriaId);
        List<ReglaPosicionEquipo> reglas = convocatoria.getDeporte() == null
                ? List.of()
                : reglaPosicionEquipoRepository.findByDeporteIdAndActivoTrueOrderByPosicionNombreAsc(convocatoria.getDeporte().getId());
        List<Asistencia> asistencias = asistenciaRepository.findByConvocatoriaId(convocatoriaId);

        Long currentUserId = securityService.getCurrentUserId();
        boolean gestionaTodo = convocatoriaAccessService.canEdit(convocatoria, currentUserId);
        for (ConvocatoriaGrupoEquipo equipo : equipos) {
            if (!gestionaTodo && !convocatoriaAccessService.organizaGrupo(equipo.getGrupo().getId(), currentUserId)) continue;
            List<Asistencia> candidatos = asistencias.stream()
                    .filter(a -> a.getBando() != null && a.getBando().getId().equals(equipo.getEquipo().getId()))
                    .filter(a -> a.getEstado() == EstadoAsistencia.ASISTIRE || a.getEstado() == EstadoAsistencia.LISTA_ESPERA)
                    .sorted(cupoService.orden(convocatoria, equipo.getGrupo()))
                    .toList();
            recalcularEquipoPorPosicion(equipo, candidatos, reglas);
        }

        List<Asistencia> saved = asistenciaRepository.saveAll(asistencias);
        List<AsistenciaResponse> responses = saved.stream()
                .map(asistenciaMapper::toResponse)
                .collect(Collectors.toList());
        if (convocatoria.getDeporte() != null) {
            populateUserPositions(responses, convocatoria.getDeporte().getId());
        }
        return responses;
    }

    private void recalcularEquipoPorPosicion(
            ConvocatoriaGrupoEquipo equipo,
            List<Asistencia> candidatos,
            List<ReglaPosicionEquipo> reglas
    ) {
        int cupo = cupoTitularesPorEquipo(equipo.getConvocatoria());
        java.util.Set<Long> titularesIds = new java.util.LinkedHashSet<>();

        for (ReglaPosicionEquipo regla : reglas) {
            int cantidad = regla.getCantidadTitulares() != null ? regla.getCantidadTitulares() : 0;
            if (cantidad <= 0) {
                continue;
            }
            List<Asistencia> matches = candidatos.stream()
                    .filter(a -> !titularesIds.contains(a.getId()))
                    .filter(a -> matchesPosicion(a, regla.getPosicion()))
                    .toList();
            int asignados = 0;
            for (Asistencia asistencia : matches) {
                if (titularesIds.size() >= cupo || asignados >= cantidad) {
                    break;
                }
                titularesIds.add(asistencia.getId());
                asistencia.setPosicionAsignada(regla.getPosicion());
                asignados++;
            }
        }

        for (Asistencia asistencia : candidatos) {
            if (titularesIds.size() >= cupo) {
                break;
            }
            titularesIds.add(asistencia.getId());
            if (asistencia.getPosicionAsignada() == null) {
                asistencia.setPosicionAsignada(resolvePreferredPosition(asistencia));
            }
        }

        for (Asistencia asistencia : candidatos) {
            if (titularesIds.contains(asistencia.getId())) {
                asistencia.setEstado(EstadoAsistencia.ASISTIRE);
                asistencia.setTipoConfirmacion(TipoConfirmacion.TITULAR);
            } else {
                asistencia.setEstado(EstadoAsistencia.LISTA_ESPERA);
                asistencia.setTipoConfirmacion(TipoConfirmacion.ESPERA);
                asistencia.setPosicionAsignada(null);
            }
        }
    }

    private boolean matchesPosicion(Asistencia asistencia, PosicionesDeporte posicion) {
        if (posicion == null) {
            return false;
        }
        if (asistencia.getPosicionAsignada() != null && asistencia.getPosicionAsignada().getId().equals(posicion.getId())) {
            return true;
        }
        if (asistencia.getPosicionPreferida() != null && asistencia.getPosicionPreferida().getId().equals(posicion.getId())) {
            return true;
        }
        return asistencia.getPosicionesPreferidas() != null
                && asistencia.getPosicionesPreferidas().stream().anyMatch(p -> p.getId().equals(posicion.getId()));
    }

    private PosicionesDeporte resolvePreferredPosition(Asistencia asistencia) {
        if (asistencia.getPosicionAsignada() != null) {
            return asistencia.getPosicionAsignada();
        }
        if (asistencia.getPosicionPreferida() != null) {
            return asistencia.getPosicionPreferida();
        }
        if (asistencia.getPosicionesPreferidas() != null && !asistencia.getPosicionesPreferidas().isEmpty()) {
            return asistencia.getPosicionesPreferidas().get(0);
        }
        return null;
    }

}
