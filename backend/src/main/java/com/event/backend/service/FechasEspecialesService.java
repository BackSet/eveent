package com.event.backend.service;

import com.event.backend.dto.celebracion.FechasEspecialesResponse;
import com.event.backend.dto.celebracion.FechasEspecialesResponse.Celebracion;
import com.event.backend.dto.celebracion.FechasEspecialesResponse.Fecha;
import com.event.backend.dto.celebracion.FechasEspecialesResponse.Opcion;
import com.event.backend.dto.celebracion.PartidoCercanoResponse;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.Asistencia;
import com.event.backend.model.Cobro;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.EstadoConvocatoria;
import com.event.backend.model.Grupo;
import com.event.backend.model.MotivoCelebracion;
import com.event.backend.model.TipoCobro;
import com.event.backend.model.Usuario;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.CobroRepository;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.security.SecurityService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.MonthDay;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Stream;

/**
 * Fechas especiales de mis grupos: los cumpleaños, que se avisan solos, y lo que alguien ha organizado.
 * Nadie recibe su propio cumpleaños ni las sorpresas que le preparan.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class FechasEspecialesService {

    private static final int DIAS_DE_AVISO = 15;
    /** Un partido a esta distancia todavía sirve para celebrar. */
    private static final int DIAS_DEL_PARTIDO = 7;
    private static final List<EstadoConvocatoria> EN_MARCHA = List.of(EstadoConvocatoria.ABIERTA, EstadoConvocatoria.EN_PROGRESO);

    private final GrupoRepository grupoRepository;
    private final CobroRepository cobroRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final ConvocatoriaGrupoEquipoRepository convocatoriaGrupoEquipoRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final CuentaService cuentaService;
    private final CobroPartidoService cobroPartidoService;
    private final GrupoService grupoService;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final SecurityService securityService;

    /** @param grupoId solo las de ese grupo, o null para todos los míos. */
    public FechasEspecialesResponse proximas(Long grupoId) {
        Long yo = securityService.getCurrentUserId();
        List<Grupo> grupos = grupoId != null ? List.of(grupoService.cargarVisible(grupoId)) : grupoRepository.findByCreadoPorIdOrMiembroId(yo);
        // Quien mira puede estar en otra zona horaria, donde todavía es el día anterior. La app descarta las que ya pasaron.
        LocalDate desde = LocalDate.now().minusDays(1);

        List<Cobro> celebraciones = celebraciones(grupos);
        List<Fecha> fechas = new ArrayList<>(cumpleanosSinCelebrar(grupos, celebraciones, u -> {
            LocalDate dia = siguiente(u, desde);
            return dia.isAfter(desde.plusDays(DIAS_DE_AVISO + 1)) ? null : dia;
        }));
        celebraciones.stream()
                .filter(c -> !c.esSorpresaPara(yo) && !ultimoDia(c).isBefore(desde))
                .filter(c -> c.getConvocatoria() == null || c.getConvocatoria().getEstado() != EstadoConvocatoria.CANCELADA)
                .map(FechasEspecialesService::toFecha)
                .forEach(fechas::add);
        fechas.sort(Comparator.comparing((Fecha f) -> f.getCelebracion() != null ? f.getCelebracion().getFecha() : f.getFecha())
                .thenComparing(Fecha::getNombre));
        return new FechasEspecialesResponse(fechas,
                grupos.stream().filter(grupoService::puedeGestionarMiembros).map(FechasEspecialesService::toOpcion).toList());
    }

    /** Cumpleaños cerca de un partido que nadie organiza todavía, entre la gente que puede ir. */
    public List<Fecha> sinCelebrarEn(Long convocatoriaId) {
        Convocatoria partido = cargarPartido(convocatoriaId);
        if (!EN_MARCHA.contains(partido.getEstado())) return List.of();

        Set<Long> grupoIds = new HashSet<>(convocatoriaGrupoEquipoRepository.findGrupoIdsByConvocatoriaId(convocatoriaId));
        if (partido.getGrupo() != null) grupoIds.add(partido.getGrupo().getId());
        Map<Long, EstadoAsistencia> respuestas = new HashMap<>();
        for (Asistencia a : asistenciaRepository.findByConvocatoriaId(convocatoriaId)) {
            if (a.getUsuario() != null) respuestas.put(a.getUsuario().getId(), a.getEstado());
        }
        List<Grupo> grupos = grupoRepository.findByCreadoPorIdOrMiembroId(securityService.getCurrentUserId()).stream()
                .filter(g -> grupoIds.isEmpty() || grupoIds.contains(g.getId()))
                .toList();
        LocalDate dia = partido.getFechaHora().toLocalDate();
        return cumpleanosSinCelebrar(grupos, celebraciones(grupos), u -> {
            EstadoAsistencia respuesta = respuestas.get(u.getId());
            boolean puedeIr = grupoIds.isEmpty() ? respuesta == EstadoAsistencia.ASISTIRE : respuesta != EstadoAsistencia.NO_ASISTIRE;
            LocalDate cumple = masCercano(u, dia);
            return puedeIr && distancia(cumple, dia) <= DIAS_DEL_PARTIDO ? cumple : null;
        });
    }

    /** @param convocatoriaId el partido que se quiere usar, o null para buscar el más cercano al día. */
    public Optional<PartidoCercanoResponse> partidoCercano(Long grupoId, LocalDate dia, Long homenajeadoId, Long convocatoriaId) {
        Grupo grupo = grupoService.cargarVisible(grupoId);
        Optional<Convocatoria> partido = convocatoriaId != null ? Optional.of(cargarPartido(convocatoriaId)) : buscarPartido(grupo, dia);
        return partido.map(p -> PartidoCercanoResponse.builder()
                .id(p.getId())
                .fechaHora(p.getFechaHora())
                .personas(cuentaService.previstasParaCelebrar(p, grupo, homenajeadoId))
                .cuota(cobroPartidoService.cuotaDePartido(p, grupoId))
                .build());
    }

    private Optional<Convocatoria> buscarPartido(Grupo grupo, LocalDate dia) {
        Long yo = securityService.getCurrentUserId();
        LocalDateTime ahora = LocalDateTime.now();
        LocalDateTime desde = dia.minusDays(DIAS_DEL_PARTIDO).atStartOfDay();
        return convocatoriaRepository.findDeGrupoEntre(grupo.getId(), EN_MARCHA,
                        desde.isAfter(ahora) ? desde : ahora, dia.plusDays(DIAS_DEL_PARTIDO + 1).atStartOfDay()).stream()
                .filter(c -> convocatoriaAccessService.canView(c, yo))
                .min(Comparator.comparingLong(c -> distancia(c.getFechaHora().toLocalDate(), dia)));
    }

    /** @param dia cuándo cumple años cada persona, o null si no interesa ahora. */
    private List<Fecha> cumpleanosSinCelebrar(List<Grupo> grupos, List<Cobro> celebraciones, Function<Usuario, LocalDate> dia) {
        Long yo = securityService.getCurrentUserId();
        Map<Long, Usuario> gente = new LinkedHashMap<>();
        for (Grupo g : grupos) {
            for (Usuario u : g.getMiembros()) {
                if (!u.getId().equals(yo) && u.getCumpleanos() != null && u.getActivo()) gente.put(u.getId(), u);
            }
        }
        List<Fecha> fechas = new ArrayList<>();
        for (Usuario u : gente.values()) {
            LocalDate fecha = dia.apply(u);
            if (fecha == null || celebraciones.stream().anyMatch(c -> CuentaService.esDelCumpleanos(c, u.getId(), fecha))) continue;
            fechas.add(Fecha.builder()
                    .motivo(MotivoCelebracion.CUMPLEANOS)
                    .nombre("Cumpleaños de " + u.getNombre())
                    .homenajeadoId(u.getId())
                    .homenajeadoNombre(u.getNombre())
                    .fecha(fecha)
                    .grupos(grupos.stream()
                            .filter(g -> g.getMiembros().contains(u) && cuentaService.puedeCelebrar(g, u.getId()))
                            .map(FechasEspecialesService::toOpcion)
                            .toList())
                    .build());
        }
        return fechas;
    }

    private List<Cobro> celebraciones(List<Grupo> grupos) {
        return grupos.isEmpty() ? List.of()
                : cobroRepository.findByGrupoIdInAndTipo(grupos.stream().map(Grupo::getId).toList(), TipoCobro.CELEBRACION);
    }

    private Convocatoria cargarPartido(Long id) {
        Convocatoria partido = convocatoriaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));
        convocatoriaAccessService.assertCanView(partido, securityService.getCurrentUserId());
        return partido;
    }

    private static LocalDate ultimoDia(Cobro c) {
        return c.getDia().isAfter(c.getFechaEspecial()) ? c.getDia() : c.getFechaEspecial();
    }

    private static Fecha toFecha(Cobro c) {
        Usuario homenajeado = c.getHomenajeado();
        return Fecha.builder()
                .motivo(c.getMotivo())
                .nombre(c.getNombre())
                .homenajeadoId(homenajeado != null ? homenajeado.getId() : null)
                .homenajeadoNombre(homenajeado != null ? homenajeado.getNombre() : null)
                .fecha(c.getFechaEspecial())
                .celebracion(new Celebracion(c.getId(), c.getGrupo().getId(), c.getDia(), c.getSorpresa()))
                .grupos(List.of())
                .build();
    }

    private static Opcion toOpcion(Grupo g) {
        return new Opcion(g.getId(), g.getNombre());
    }

    private static long distancia(LocalDate a, LocalDate b) {
        return Math.abs(ChronoUnit.DAYS.between(a, b));
    }

    // El 29 de febrero cae en 28 los años que no son bisiestos.

    static LocalDate siguiente(Usuario u, LocalDate desde) {
        MonthDay dia = MonthDay.parse("--" + u.getCumpleanos());
        LocalDate esteAno = dia.atYear(desde.getYear());
        return esteAno.isBefore(desde) ? dia.atYear(desde.getYear() + 1) : esteAno;
    }

    static LocalDate masCercano(Usuario u, LocalDate cerca) {
        MonthDay dia = MonthDay.parse("--" + u.getCumpleanos());
        return Stream.of(-1, 0, 1).map(n -> dia.atYear(cerca.getYear() + n)).min(Comparator.comparingLong(d -> distancia(d, cerca))).orElseThrow();
    }
}
