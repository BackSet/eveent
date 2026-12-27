package com.event.backend.service;

import com.event.backend.dto.aviso.AvisoRequest;
import com.event.backend.dto.aviso.AvisoResponse;
import com.event.backend.dto.aviso.InformacionPartidoResponse;
import com.event.backend.dto.aviso.PartidoPendienteResponse;
import com.event.backend.dto.regla.ReglaRequest;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.Asistencia;
import com.event.backend.model.Aviso;
import com.event.backend.model.AvisoLectura;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.EstadoConvocatoria;
import com.event.backend.model.Regla;
import com.event.backend.model.TipoRegla;
import com.event.backend.model.Usuario;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.AvisoLecturaRepository;
import com.event.backend.repository.AvisoRepository;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.security.SecurityService;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Avisos de un partido y quién ha leído sus reglas y avisos. */
@Service
@RequiredArgsConstructor
@Transactional
public class AvisoService {

    private static final List<EstadoAsistencia> VAN = List.of(EstadoAsistencia.ASISTIRE, EstadoAsistencia.LISTA_ESPERA);
    private static final List<EstadoConvocatoria> EN_MARCHA = List.of(EstadoConvocatoria.ABIERTA, EstadoConvocatoria.EN_PROGRESO);

    private final AvisoRepository avisoRepository;
    private final AvisoLecturaRepository lecturaRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final ReglaService reglaService;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final SecurityService securityService;

    // ── Consultar ───────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public InformacionPartidoResponse informacion(Long convocatoriaId) {
        Convocatoria c = cargar(convocatoriaId);
        Long userId = securityService.getCurrentUserId();
        convocatoriaAccessService.assertCanView(c, userId);
        return informacion(c, userId);
    }

    private InformacionPartidoResponse informacion(Convocatoria c, Long userId) {
        List<Regla> reglas = reglaService.aplicables(c);
        List<Aviso> avisos = avisoRepository.findByConvocatoriaIdOrderByFechaDescIdDesc(c.getId());
        LocalDateTime ultimoCambio = ultimoCambio(reglas, avisos);
        boolean gestiona = convocatoriaAccessService.canEdit(c, userId);

        InformacionPartidoResponse.InformacionPartidoResponseBuilder builder = InformacionPartidoResponse.builder()
                .reglas(ReglaService.toResponses(reglas))
                .avisos(toResponses(avisos))
                .minutosAntes(minutosAntes(reglas))
                .ultimoCambio(ultimoCambio)
                .pendiente(tienePendientes(reglas, avisos, userId, leidoEn(c.getId(), userId)))
                .puedeGestionar(gestiona)
                .puedeAvisar(gestiona && EN_MARCHA.contains(c.getEstado()))
                .puedeEditarReglas(gestiona && reglasEditables(c));
        if (gestiona) {
            Map<Long, LocalDateTime> lecturas = lecturaRepository.findByConvocatoriaId(c.getId()).stream()
                    .collect(Collectors.toMap(l -> l.getUsuario().getId(), AvisoLectura::getLeidoEn));
            int enterados = 0;
            List<String> faltan = new ArrayList<>();
            List<String> sinCuenta = new ArrayList<>();
            for (Asistencia a : asistenciaRepository.findByConvocatoriaId(c.getId())) {
                if (!VAN.contains(a.getEstado())) continue;
                if (a.getUsuario() == null) {
                    sinCuenta.add(a.getNombreExterno());
                } else if (tienePendientes(reglas, avisos, a.getUsuario().getId(), lecturas.get(a.getUsuario().getId()))) {
                    faltan.add(a.getUsuario().getNombre());
                } else {
                    enterados++;
                }
            }
            builder.enterados(enterados).faltan(faltan).sinCuenta(sinCuenta);
        }
        return builder.build();
    }

    /** Partidos a los que va quien consulta y que tienen algo sin leer, del más cercano al más lejano. */
    @Transactional(readOnly = true)
    public List<PartidoPendienteResponse> pendientes() {
        Long userId = securityService.getCurrentUserId();
        return asistenciaRepository.findConvocatoriasDeUsuario(userId, VAN, EN_MARCHA).stream()
                .map(c -> {
                    LocalDateTime leido = leidoEn(c.getId(), userId);
                    List<Aviso> avisos = avisoRepository.findByConvocatoriaIdOrderByFechaDescIdDesc(c.getId()).stream()
                            .filter(a -> sinLeer(a, userId, leido))
                            .toList();
                    boolean reglasNuevas = reglaService.aplicables(c).stream()
                            .anyMatch(r -> sinLeer(r, userId, leido));
                    return PartidoPendienteResponse.builder()
                            .convocatoriaId(c.getId())
                            .titulo(c.getTitulo())
                            .fechaHora(c.getFechaHora())
                            .avisos(toResponses(avisos))
                            .reglasNuevas(reglasNuevas)
                            .build();
                })
                .filter(p -> p.getReglasNuevas() || !p.getAvisos().isEmpty())
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AvisoResponse> avisosDe(Long convocatoriaId) {
        return toResponses(avisoRepository.findByConvocatoriaIdOrderByFechaDescIdDesc(convocatoriaId));
    }

    // ── Publicar ────────────────────────────────────────────────────────

    public InformacionPartidoResponse publicar(Long convocatoriaId, AvisoRequest request) {
        Convocatoria c = cargar(convocatoriaId);
        Long userId = securityService.getCurrentUserId();
        assertGestiona(c, userId);
        if (!EN_MARCHA.contains(c.getEstado())) {
            throw new BusinessException("Solo se puede avisar en partidos publicados que no han terminado.");
        }
        crear(c, request.getTexto().trim(), Boolean.TRUE.equals(request.getImportante()), false);
        return informacion(c, userId);
    }

    /** Aviso que genera la aplicación cuando quien organiza cambia algo que afecta a todos. */
    public void avisarCambio(Convocatoria c, String texto) {
        crear(c, texto, true, true);
    }

    private void crear(Convocatoria c, String texto, boolean importante, boolean automatico) {
        avisoRepository.save(Aviso.builder()
                .convocatoria(c)
                .autor(securityService.getCurrentUser())
                .texto(texto)
                .importante(importante)
                .automatico(automatico)
                .fecha(LocalDateTime.now().truncatedTo(ChronoUnit.MILLIS))
                .build());
    }

    public InformacionPartidoResponse eliminar(Long convocatoriaId, Long avisoId) {
        Convocatoria c = cargar(convocatoriaId);
        Long userId = securityService.getCurrentUserId();
        assertGestiona(c, userId);
        Aviso aviso = avisoRepository.findById(avisoId)
                .filter(a -> a.getConvocatoria().getId().equals(convocatoriaId))
                .orElseThrow(() -> new NotFoundException("Ese aviso ya no existe."));
        avisoRepository.delete(aviso);
        return informacion(c, userId);
    }

    public InformacionPartidoResponse guardarReglas(Long convocatoriaId, List<ReglaRequest> reglas) {
        Convocatoria c = cargar(convocatoriaId);
        Long userId = securityService.getCurrentUserId();
        assertGestiona(c, userId);
        ConvocatoriaScheduleHelper.assertConvocatoriaEditable(c);
        reglaService.guardarDeConvocatoria(c, reglas);
        return informacion(c, userId);
    }

    // ── Leer ────────────────────────────────────────────────────────────

    public InformacionPartidoResponse marcarLeido(Long convocatoriaId, LocalDateTime hasta) {
        Convocatoria c = cargar(convocatoriaId);
        Long userId = securityService.getCurrentUserId();
        convocatoriaAccessService.assertCanView(c, userId);
        LocalDateTime ahora = LocalDateTime.now();
        lecturaRepository.marcar(convocatoriaId, userId, hasta != null && hasta.isBefore(ahora) ? hasta : ahora);
        return informacion(c, userId);
    }

    /** Quien confirma desde un enlace ha tenido las reglas y avisos delante del botón. */
    public void marcarLeidoDesdeInvitacion(Long convocatoriaId, Long usuarioId) {
        lecturaRepository.marcar(convocatoriaId, usuarioId, LocalDateTime.now());
    }

    // ── Apoyo ───────────────────────────────────────────────────────────

    private Convocatoria cargar(Long id) {
        return convocatoriaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));
    }

    private void assertGestiona(Convocatoria c, Long userId) {
        if (!convocatoriaAccessService.canEdit(c, userId)) {
            throw new ForbiddenException("Solo quien organiza el partido puede cambiar sus reglas y avisos.");
        }
    }

    private static boolean reglasEditables(Convocatoria c) {
        return c.getEstado() == EstadoConvocatoria.BORRADOR || c.getEstado() == EstadoConvocatoria.ABIERTA;
    }

    private LocalDateTime leidoEn(Long convocatoriaId, Long userId) {
        return lecturaRepository.findByConvocatoriaIdAndUsuarioId(convocatoriaId, userId)
                .map(AvisoLectura::getLeidoEn)
                .orElse(null);
    }

    // Quien escribe algo ya lo conoce: nunca le queda pendiente.

    private static boolean tienePendientes(List<Regla> reglas, List<Aviso> avisos, Long userId, LocalDateTime leido) {
        return reglas.stream().anyMatch(r -> sinLeer(r, userId, leido)) || avisos.stream().anyMatch(a -> sinLeer(a, userId, leido));
    }

    private static boolean sinLeer(Regla r, Long userId, LocalDateTime leido) {
        return sinLeer(r.getFechaActualizacion(), r.getAutor(), userId, leido);
    }

    private static boolean sinLeer(Aviso a, Long userId, LocalDateTime leido) {
        return sinLeer(a.getFecha(), a.getAutor(), userId, leido);
    }

    private static boolean sinLeer(LocalDateTime cambio, Usuario autor, Long userId, LocalDateTime leido) {
        boolean propio = autor != null && autor.getId().equals(userId);
        return !propio && (leido == null || cambio.isAfter(leido));
    }

    private static LocalDateTime ultimoCambio(List<Regla> reglas, List<Aviso> avisos) {
        return Stream.concat(reglas.stream().map(Regla::getFechaActualizacion), avisos.stream().map(Aviso::getFecha))
                .max(LocalDateTime::compareTo)
                .orElse(null);
    }

    static Integer minutosAntes(List<Regla> reglas) {
        return reglas.stream()
                .filter(r -> r.getTipo() == TipoRegla.LLEGADA)
                .map(Regla::getMinutosAntes)
                .findFirst()
                .orElse(null);
    }

    private static List<AvisoResponse> toResponses(List<Aviso> avisos) {
        return avisos.stream()
                .map(a -> AvisoResponse.builder()
                        .id(a.getId())
                        .texto(a.getTexto())
                        .importante(a.getImportante())
                        .automatico(a.getAutomatico())
                        .autorNombre(a.getAutor() != null ? a.getAutor().getNombre() : null)
                        .fecha(a.getFecha())
                        .build())
                .toList();
    }
}
