package com.event.backend.service;

import com.event.backend.dto.configuracion_recurrente.ConfiguracionRecurrenteRequest;
import com.event.backend.dto.configuracion_recurrente.ConfiguracionRecurrenteResponse;
import com.event.backend.dto.configuracion_recurrente.ConfiguracionRecurrenteResponse.HorarioDiaResponse;
import com.event.backend.dto.reto.RetoResponse.Opcion;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.ConfiguracionRecurrente;
import com.event.backend.model.Deporte;
import com.event.backend.model.Grupo;
import com.event.backend.model.HorarioDia;
import com.event.backend.model.ModoFormacion;
import com.event.backend.model.TipoInvitacion;
import com.event.backend.model.Usuario;
import com.event.backend.repository.ConfiguracionRecurrenteRepository;
import com.event.backend.repository.DeporteRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.security.SecurityService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional
public class ConfiguracionRecurrenteService {

    private final ConfiguracionRecurrenteRepository configuracionRepository;
    private final DeporteRepository deporteRepository;
    private final GrupoRepository grupoRepository;
    private final SecurityService securityService;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final ReglaService reglaService;
    private final RetoService retoService;
    private final com.event.backend.repository.UsuarioRepository usuarioRepository;

    @Transactional(readOnly = true)
    public List<ConfiguracionRecurrenteResponse> findAll() {
        if (!canManageAnyRecurrente()) {
            Long userId = securityService.getCurrentUserId();
            return configuracionRepository.findByCreadoPorId(userId).stream()
                    .map(this::toResponse)
                    .toList();
        }
        return configuracionRepository.findAll().stream()
                .filter(this::canManageRecurrente)
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ConfiguracionRecurrenteResponse findById(Long id) {
        ConfiguracionRecurrente config = configuracionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Configuracion recurrente no encontrada con id: " + id));
        if (!canManageRecurrente(config)) {
            throw new ForbiddenException("No tienes permiso para ver esta configuracion");
        }
        return conReglas(config);
    }

    public ConfiguracionRecurrenteResponse create(ConfiguracionRecurrenteRequest request) {
        Usuario creador = securityService.getCurrentUser();
        Deporte deporte = deporteRepository.findById(request.getDeporteId())
                .orElseThrow(() -> new NotFoundException("Deporte no encontrado"));

        Grupo grupoDestino = null;
        if (request.getGrupoDestinoId() != null) {
            grupoDestino = grupoRepository.findById(request.getGrupoDestinoId())
                    .orElseThrow(() -> new NotFoundException("Grupo de destino no encontrado"));
        }

        Map<String, HorarioDia> horarios = convertHorarios(request.getHorariosPorDia());

        ModoFormacion modoFormacion = request.getModoFormacion() != null
                ? request.getModoFormacion()
                : ModoFormacion.BALANCEADO;
        // Al rival no hace falta organizarlo: cada partido se le propone y él decide.
        List<Long> gruposEquipoIds = modoFormacion == ModoFormacion.EQUIPOS_POR_GRUPO
                ? retoService.conAnfitrionPrimero(request.getGrupoEquipoIds()) : null;
        if (grupoDestino != null) convocatoriaAccessService.assertCanUseGrupos(List.of(grupoDestino.getId()));
        TipoInvitacion tipo = tipoDe(request, modoFormacion);
        assertGrupoSiHaceFalta(tipo, modoFormacion, grupoDestino);

        ConfiguracionRecurrente config = ConfiguracionRecurrente.builder()
                .titulo(request.getTitulo())
                .descripcion(request.getDescripcion())
                .deporte(deporte)
                .lugar(request.getLugar())
                .creadoPor(creador)
                .cupoMaximo(request.getCupoMaximo() != null ? request.getCupoMaximo() : 0)
                .categoria(request.getCategoria())
                .rruleExpression(request.getRruleExpression())
                .horariosPorDia(horarios)
                .grupoDestino(grupoDestino)
                .modoFormacion(modoFormacion)
                .grupoEquipoIds(gruposEquipoIds)
                .tipoInvitacion(tipo)
                .invitadoIds(request.getInvitadoIds())
                .activo(request.getActivo() == null || request.getActivo())
                .horasLimiteAntes(request.getHorasLimiteAntes())
                .publicarAutomaticamente(request.getPublicarAutomaticamente() == null || request.getPublicarAutomaticamente())
                .build();

        config = configuracionRepository.save(config);
        guardarReglas(config, request);
        return conReglas(config);
    }

    private void guardarReglas(ConfiguracionRecurrente config, ConfiguracionRecurrenteRequest request) {
        if (request.getReglas() != null) {
            reglaService.guardarDeConfiguracion(config, request.getReglas());
        }
    }

    private ConfiguracionRecurrenteResponse conReglas(ConfiguracionRecurrente config) {
        ConfiguracionRecurrenteResponse response = toResponse(config);
        response.setReglas(reglaService.deConfiguracion(config.getId()));
        return response;
    }

    public ConfiguracionRecurrenteResponse update(Long id, ConfiguracionRecurrenteRequest request) {
        ConfiguracionRecurrente config = configuracionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Configuracion no encontrada"));

        if (!canManageRecurrente(config)) {
            throw new ForbiddenException("No tienes permiso para editar esta configuracion");
        }

        if (request.getTitulo() != null) config.setTitulo(request.getTitulo());
        if (request.getDescripcion() != null) config.setDescripcion(request.getDescripcion());
        if (request.getLugar() != null) config.setLugar(request.getLugar());
        if (request.getCupoMaximo() != null) config.setCupoMaximo(request.getCupoMaximo());
        if (request.getCategoria() != null) config.setCategoria(request.getCategoria());
        if (request.getRruleExpression() != null) config.setRruleExpression(request.getRruleExpression());
        if (request.getHorariosPorDia() != null) config.setHorariosPorDia(convertHorarios(request.getHorariosPorDia()));
        if (request.getActivo() != null) config.setActivo(request.getActivo());
        // El formulario envía siempre la regla completa: null en horasLimiteAntes significa "sin límite".
        config.setHorasLimiteAntes(request.getHorasLimiteAntes());
        if (request.getPublicarAutomaticamente() != null) config.setPublicarAutomaticamente(request.getPublicarAutomaticamente());

        if (request.getDeporteId() != null && (config.getDeporte() == null || !request.getDeporteId().equals(config.getDeporte().getId()))) {
            Deporte deporte = deporteRepository.findById(request.getDeporteId())
                    .orElseThrow(() -> new NotFoundException("Deporte no encontrado"));
            config.setDeporte(deporte);
        }

        // Solo se validan los grupos que cambian: mantener los ya asignados no requiere organizarlos.
        List<Long> gruposNuevos = new java.util.ArrayList<>();
        Long destinoActualId = config.getGrupoDestino() != null ? config.getGrupoDestino().getId() : null;
        if (request.getGrupoDestinoId() != null && !request.getGrupoDestinoId().equals(destinoActualId)) {
            gruposNuevos.add(request.getGrupoDestinoId());
        }
        convocatoriaAccessService.assertCanUseGrupos(gruposNuevos);

        if (request.getGrupoDestinoId() != null) {
            Grupo grupo = grupoRepository.findById(request.getGrupoDestinoId())
                    .orElseThrow(() -> new NotFoundException("Grupo no encontrado"));
            config.setGrupoDestino(grupo);
        } else if (request.getGrupoDestinoId() == null && config.getGrupoDestino() != null) {
            config.setGrupoDestino(null);
        }

        if (request.getModoFormacion() != null) {
            ModoFormacion modoFormacion = request.getModoFormacion();
            config.setModoFormacion(modoFormacion);
            if (modoFormacion == ModoFormacion.EQUIPOS_POR_GRUPO) {
                config.setGrupoEquipoIds(gruposDe(config, request.getGrupoEquipoIds()));
            } else {
                // Al volver a balanceado, limpiamos los grupos participantes.
                config.setGrupoEquipoIds(null);
            }
        } else if (request.getGrupoEquipoIds() != null && config.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO) {
            config.setGrupoEquipoIds(gruposDe(config, request.getGrupoEquipoIds()));
        }
        if (request.getTipoInvitacion() != null) config.setTipoInvitacion(tipoDe(request, config.getModoFormacion()));
        if (request.getInvitadoIds() != null) config.setInvitadoIds(request.getInvitadoIds());
        assertGrupoSiHaceFalta(config.getTipoInvitacion(), config.getModoFormacion(), config.getGrupoDestino());

        config = configuracionRepository.save(config);
        guardarReglas(config, request);
        return conReglas(config);
    }

    /** Quien edita puede no organizar el grupo anfitrión: si ese no cambia, no se comprueba. */
    private List<Long> gruposDe(ConfiguracionRecurrente config, List<Long> pedidos) {
        List<Long> actuales = config.getGrupoEquipoIds();
        if (pedidos == null) pedidos = actuales;
        if (pedidos == null || actuales == null || actuales.isEmpty() || !pedidos.contains(actuales.getFirst())) {
            return retoService.conAnfitrionPrimero(pedidos);
        }
        java.util.Set<Long> ids = new java.util.LinkedHashSet<>();
        ids.add(actuales.getFirst());
        pedidos.stream().filter(java.util.Objects::nonNull).forEach(ids::add);
        return new java.util.ArrayList<>(ids);
    }

    private static TipoInvitacion tipoDe(ConfiguracionRecurrenteRequest request, ModoFormacion modo) {
        boolean deGrupo = modo == ModoFormacion.EQUIPOS_POR_GRUPO || request.getGrupoDestinoId() != null;
        TipoInvitacion tipo = request.getTipoInvitacion();
        if (tipo == null) return deGrupo ? TipoInvitacion.GRUPO : TipoInvitacion.ABIERTA;
        return modo == ModoFormacion.EQUIPOS_POR_GRUPO && tipo == TipoInvitacion.MANUAL ? TipoInvitacion.GRUPO : tipo;
    }

    private static void assertGrupoSiHaceFalta(TipoInvitacion tipo, ModoFormacion modo, Grupo grupo) {
        if (tipo == TipoInvitacion.GRUPO && modo != ModoFormacion.EQUIPOS_POR_GRUPO && grupo == null) {
            throw new com.event.backend.exception.BusinessException("Elige el grupo del partido.");
        }
    }

    public void delete(Long id) {
        ConfiguracionRecurrente config = configuracionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Configuracion no encontrada"));

        if (!canManageRecurrente(config)) {
            throw new ForbiddenException("No tienes permiso para eliminar esta configuracion");
        }

        configuracionRepository.delete(config);
    }

    private boolean canManageAnyRecurrente() {
        return securityService.isSuperAdmin() || securityService.hasAuthority("editar_convocatorias");
    }

    private boolean canManageRecurrente(ConfiguracionRecurrente config) {
        Long currentUserId = securityService.getCurrentUserId();
        boolean isOwner = config.getCreadoPor() != null && config.getCreadoPor().getId().equals(currentUserId);
        // Las privadas de otras personas no se alcanzan solo con el permiso de editar.
        return isOwner || securityService.isSuperAdmin()
                || (config.getTipoInvitacion() == TipoInvitacion.ABIERTA && canManageAnyRecurrente());
    }

    /** El generador mira los partidos de hoy y de los próximos días hasta este tope. */
    public static final int MAX_DIAS_ANTES = 7;

    private Map<String, HorarioDia> convertHorarios(Map<String, ConfiguracionRecurrenteRequest.HorarioDiaRequest> requestMap) {
        if (requestMap == null) return new HashMap<>();
        Map<String, HorarioDia> result = new HashMap<>();
        requestMap.forEach((key, value) -> {
            if (value != null) {
                int diasAntes = value.getDiasAntes() != null ? value.getDiasAntes() : 0;
                if (diasAntes < 0 || diasAntes > MAX_DIAS_ANTES) {
                    throw new com.event.backend.exception.BusinessException("Las confirmaciones se pueden abrir hasta " + MAX_DIAS_ANTES + " días antes del partido.");
                }
                if (diasAntes == 0 && value.getHoraApertura() != null && value.getHoraEvento() != null &&
                    value.getHoraApertura().compareTo(value.getHoraEvento()) >= 0) {
                    throw new com.event.backend.exception.BusinessException("La hora de apertura debe ser estrictamente anterior a la hora del evento para el día " + key + ".");
                }
                result.put(key, new HorarioDia(value.getHoraApertura(), value.getHoraEvento(), value.getDuracionMinutos(), diasAntes));
            }
        });
        return result;
    }

    /** En el orden de la regla: primero el que organiza. */
    private List<Opcion> gruposEquipo(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return List.of();
        return grupoRepository.findAllById(ids).stream()
                .sorted(java.util.Comparator.comparingInt(g -> ids.indexOf(g.getId())))
                .map(g -> new Opcion(g.getId(), g.getNombre()))
                .toList();
    }

    private ConfiguracionRecurrenteResponse toResponse(ConfiguracionRecurrente config) {
        Map<String, HorarioDiaResponse> horariosResponse = new HashMap<>();
        if (config.getHorariosPorDia() != null) {
            config.getHorariosPorDia().forEach((key, value) -> {
                horariosResponse.put(key, HorarioDiaResponse.builder()
                        .horaApertura(value.getHoraApertura())
                        .horaEvento(value.getHoraEvento())
                        .duracionMinutos(value.getDuracionMinutos())
                        .diasAntes(value.getDiasDeAntelacion())
                        .build());
            });
        }

        return ConfiguracionRecurrenteResponse.builder()
                .id(config.getId())
                .titulo(config.getTitulo())
                .descripcion(config.getDescripcion())
                .deporteId(config.getDeporte() != null ? config.getDeporte().getId() : null)
                .deporteNombre(config.getDeporte() != null ? config.getDeporte().getNombre() : "Sin deporte")
                .lugar(config.getLugar())
                .cupoMaximo(config.getCupoMaximo())
                .categoria(config.getCategoria())
                .rruleExpression(config.getRruleExpression())
                .horariosPorDia(horariosResponse)
                .grupoDestinoId(config.getGrupoDestino() != null ? config.getGrupoDestino().getId() : null)
                .grupoDestinoNombre(config.getGrupoDestino() != null ? config.getGrupoDestino().getNombre() : null)
                .modoFormacion(config.getModoFormacion() != null ? config.getModoFormacion() : ModoFormacion.BALANCEADO)
                .grupoEquipoIds(config.getGrupoEquipoIds())
                .gruposEquipo(gruposEquipo(config.getGrupoEquipoIds()))
                .tipoInvitacion(config.getTipoInvitacion())
                .invitados(config.getInvitadoIds() == null || config.getInvitadoIds().isEmpty() ? List.of()
                        : usuarioRepository.findAllById(config.getInvitadoIds()).stream().map(u -> new Opcion(u.getId(), u.getNombre())).toList())
                .activo(config.getActivo())
                .horasLimiteAntes(config.getHorasLimiteAntes())
                .publicarAutomaticamente(config.getPublicarAutomaticamente())
                .creadoPorId(config.getCreadoPor() != null ? config.getCreadoPor().getId() : null)
                .fechaCreacion(config.getFechaCreacion())
                .build();
    }
}
