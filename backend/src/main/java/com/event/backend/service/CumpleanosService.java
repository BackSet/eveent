package com.event.backend.service;

import com.event.backend.dto.cumpleanos.CumpleanosResponse;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.Asistencia;
import com.event.backend.model.Cobro;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.EstadoConvocatoria;
import com.event.backend.model.Grupo;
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
import java.util.Set;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.stream.Stream;

/** Avisa de los cumpleaños de la gente de mis grupos. Cada persona ve los de las demás, nunca el suyo. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CumpleanosService {

    private static final int DIAS_DE_AVISO = 15;
    /** Un partido a esta distancia todavía sirve para celebrarlo. */
    private static final int DIAS_DEL_PARTIDO = 7;
    private static final List<EstadoConvocatoria> EN_MARCHA = List.of(EstadoConvocatoria.ABIERTA, EstadoConvocatoria.EN_PROGRESO);

    private final GrupoRepository grupoRepository;
    private final CobroRepository cobroRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final ConvocatoriaGrupoEquipoRepository convocatoriaGrupoEquipoRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final CuentaService cuentaService;
    private final CajaService cajaService;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final SecurityService securityService;

    public List<CumpleanosResponse> proximos() {
        // El servidor va en UTC: en América todavía puede ser el día anterior. La app descarta los que ya pasaron.
        LocalDate desde = LocalDate.now().minusDays(1);
        return buscar(misGrupos(),
                u -> {
                    LocalDate dia = siguiente(u, desde);
                    return dia.isAfter(desde.plusDays(DIAS_DE_AVISO + 1)) ? null : dia;
                },
                (grupo, u) -> partidoCercano(grupo, siguiente(u, desde)));
    }

    /** Los que caen cerca de un partido, entre la gente que puede ir. */
    public List<CumpleanosResponse> dePartido(Long convocatoriaId) {
        Convocatoria partido = convocatoriaRepository.findById(convocatoriaId)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + convocatoriaId));
        convocatoriaAccessService.assertCanView(partido, securityService.getCurrentUserId());
        if (!EN_MARCHA.contains(partido.getEstado())) return List.of();

        Set<Long> grupoIds = new HashSet<>(convocatoriaGrupoEquipoRepository.findGrupoIdsByConvocatoriaId(convocatoriaId));
        if (partido.getGrupo() != null) grupoIds.add(partido.getGrupo().getId());
        Map<Long, EstadoAsistencia> respuestas = new HashMap<>();
        for (Asistencia a : asistenciaRepository.findByConvocatoriaId(convocatoriaId)) {
            if (a.getUsuario() != null) respuestas.put(a.getUsuario().getId(), a.getEstado());
        }
        List<Grupo> grupos = misGrupos().stream().filter(g -> grupoIds.isEmpty() || grupoIds.contains(g.getId())).toList();
        LocalDate dia = partido.getFechaHora().toLocalDate();
        return buscar(grupos,
                u -> {
                    EstadoAsistencia respuesta = respuestas.get(u.getId());
                    boolean puedeIr = grupoIds.isEmpty() ? respuesta == EstadoAsistencia.ASISTIRE : respuesta != EstadoAsistencia.NO_ASISTIRE;
                    LocalDate cumple = masCercano(u, dia);
                    return puedeIr && distancia(cumple, dia) <= DIAS_DEL_PARTIDO ? cumple : null;
                },
                (grupo, u) -> partido);
    }

    /** @param dia cuándo cumple años cada persona, o null si no interesa ahora. */
    private List<CumpleanosResponse> buscar(List<Grupo> grupos, Function<Usuario, LocalDate> dia, BiFunction<Grupo, Usuario, Convocatoria> partido) {
        Long yo = securityService.getCurrentUserId();
        Map<Long, Usuario> gente = new LinkedHashMap<>();
        for (Grupo g : grupos) {
            for (Usuario u : g.getMiembros()) {
                if (!u.getId().equals(yo) && u.getCumpleanos() != null && u.getActivo() && dia.apply(u) != null) gente.put(u.getId(), u);
            }
        }
        if (gente.isEmpty()) return List.of();

        List<Cobro> festejos = cobroRepository.findByGrupoIdInAndTipo(grupos.stream().map(Grupo::getId).toList(), TipoCobro.CUMPLEANOS);
        List<CumpleanosResponse> cumpleanos = new ArrayList<>();
        for (Usuario u : gente.values()) {
            LocalDate fecha = dia.apply(u);
            List<CumpleanosResponse.Festejo> suyos = festejos.stream()
                    .filter(c -> c.esPara(u.getId()) && CuentaService.esDelMismoCumpleanos(c, fecha))
                    .map(c -> new CumpleanosResponse.Festejo(c.getId(), c.getGrupo().getId()))
                    .toList();
            cumpleanos.add(CumpleanosResponse.builder()
                    .usuarioId(u.getId())
                    .nombre(u.getNombre())
                    .fecha(fecha)
                    .festejos(suyos)
                    .grupos(!suyos.isEmpty() ? List.of() : grupos.stream()
                            .filter(g -> g.getMiembros().contains(u) && cuentaService.puedeOrganizarFestejo(g, u.getId()))
                            .map(g -> new CumpleanosResponse.Opcion(g.getId(), g.getNombre(), toPartido(partido.apply(g, u), u)))
                            .toList())
                    .build());
        }
        cumpleanos.sort(Comparator.comparing(CumpleanosResponse::getFecha).thenComparing(CumpleanosResponse::getNombre));
        return cumpleanos;
    }

    private CumpleanosResponse.Partido toPartido(Convocatoria partido, Usuario homenajeado) {
        if (partido == null) return null;
        return CumpleanosResponse.Partido.builder()
                .id(partido.getId())
                .fechaHora(partido.getFechaHora())
                .personas(cuentaService.previstasParaFestejo(partido, homenajeado.getId()))
                .cuota(cajaService.cuotaDePartido(partido.getId()))
                .build();
    }

    private List<Grupo> misGrupos() {
        return grupoRepository.findByCreadoPorIdOrMiembroId(securityService.getCurrentUserId());
    }

    private Convocatoria partidoCercano(Grupo grupo, LocalDate dia) {
        Long yo = securityService.getCurrentUserId();
        LocalDateTime ahora = LocalDateTime.now();
        LocalDateTime desde = dia.minusDays(DIAS_DEL_PARTIDO).atStartOfDay();
        return convocatoriaRepository.findDeGrupoEntre(grupo.getId(), EN_MARCHA,
                        desde.isAfter(ahora) ? desde : ahora, dia.plusDays(DIAS_DEL_PARTIDO + 1).atStartOfDay()).stream()
                .filter(c -> convocatoriaAccessService.canView(c, yo))
                .min(Comparator.comparingLong(c -> distancia(c.getFechaHora().toLocalDate(), dia)))
                .orElse(null);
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
