package com.event.backend.service;

import com.event.backend.model.Aporte;
import com.event.backend.model.Asistencia;
import com.event.backend.model.Cobro;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.ConvocatoriaGrupoEquipo;
import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.Grupo;
import com.event.backend.model.TipoCobro;
import com.event.backend.repository.AporteRepository;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.CobroRepository;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Cómo se reparte el costo de un partido. Entre grupos, cada uno junta su parte de la cancha con su propia gente y a su
 * manera. Quién puede hacer qué lo comprueba quien llama.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class CobroPartidoService {

    /** La cuota calculada se redondea hacia arriba a 5 centavos: se puede pagar en efectivo y siempre alcanza. */
    private static final BigDecimal REDONDEO = new BigDecimal("0.05");

    private final CobroRepository cobroRepository;
    private final AporteRepository aporteRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final ConvocatoriaGrupoEquipoRepository grupoEquipoRepository;
    private final CajaService cajaService;

    // ── Quién paga y cuánto ─────────────────────────────────────────────

    /** Quienes van al partido de cada cobro, por id del cobro. La cancha entre grupos la paga solo su equipo. */
    @Transactional(readOnly = true)
    public Map<Long, List<Asistencia>> quienesVan(Collection<Cobro> cobros) {
        Set<Long> partidos = cobros.stream().map(Cobro::getConvocatoria).filter(Objects::nonNull).map(Convocatoria::getId)
                .collect(Collectors.toSet());
        if (partidos.isEmpty()) return Map.of();
        Map<Long, List<Asistencia>> porPartido = asistenciaRepository
                .findByConvocatoriaIdInAndEstado(partidos, EstadoAsistencia.ASISTIRE).stream()
                .collect(Collectors.groupingBy(s -> s.getConvocatoria().getId()));
        List<ConvocatoriaGrupoEquipo> equipos = grupoEquipoRepository.findByConvocatoriaIdInOrderByOrdenAsc(partidos);

        Map<Long, List<Asistencia>> van = new HashMap<>();
        for (Cobro c : cobros) {
            if (c.getConvocatoria() == null) continue;
            List<Asistencia> gente = porPartido.getOrDefault(c.getConvocatoria().getId(), List.of());
            boolean soloSuEquipo = c.getTipo() == TipoCobro.PARTIDO && CupoService.porGrupos(c.getConvocatoria());
            van.put(c.getId(), soloSuEquipo ? delEquipo(gente, equipos, c.getConvocatoria().getId(), c.getGrupo().getId()) : gente);
        }
        return van;
    }

    private static List<Asistencia> delEquipo(List<Asistencia> gente, List<ConvocatoriaGrupoEquipo> equipos, Long partidoId, Long grupoId) {
        Long equipoId = equipos.stream()
                .filter(e -> e.getConvocatoria().getId().equals(partidoId) && e.getGrupo().getId().equals(grupoId))
                .map(e -> e.getEquipo().getId()).findFirst().orElse(null);
        return gente.stream().filter(s -> s.getBando() != null && s.getBando().getId().equals(equipoId)).toList();
    }

    /** Las plazas que se reparten el costo (en un partido entre grupos, las de un equipo) o, sin límite, quienes ya van. */
    public static int previstas(Convocatoria partido, int van) {
        return Math.max(partido.getCupoMaximo() != null ? partido.getCupoMaximo() : 0, van);
    }

    /** Entre cuánta gente se reparte el costo de un partido que este grupo aún no ha anotado. */
    @Transactional(readOnly = true)
    public int previstas(Convocatoria partido, Long grupoId) {
        List<Asistencia> van = asistenciaRepository.findByConvocatoriaIdAndEstado(partido.getId(), EstadoAsistencia.ASISTIRE);
        if (CupoService.porGrupos(partido)) van = delEquipo(van, equipos(partido), partido.getId(), grupoId);
        return previstas(partido, van.size());
    }

    /**
     * Lo que pone cada persona. Si el grupo solo reparte, sale del costo: antes del partido, entre todas las plazas;
     * después, entre quienes jugaron. A quien no se le cobra lo pagan los demás.
     */
    static BigDecimal cuota(Cobro cobro, List<Aporte> aportes, List<Asistencia> van) {
        if (!cobro.isSeReparte()) return cobro.getCuota();
        Convocatoria partido = cobro.getConvocatoria();
        boolean jugado = yaSeJugo(partido);
        long exentos = van.stream().filter(s -> aportes.stream().anyMatch(a -> a.getExento() && esDe(a, s))).count();
        long pagan = (jugado ? van.size() : previstas(partido, van.size())) - exentos;
        return repartir(cobro.getCosto(), pagan);
    }

    static boolean yaSeJugo(Convocatoria partido) {
        return partido.getFechaHora().isBefore(LocalDateTime.now());
    }

    private static boolean esDe(Aporte a, Asistencia s) {
        if (s.getUsuario() != null) return a.getUsuario() != null && a.getUsuario().getId().equals(s.getUsuario().getId());
        return a.getAsistencia() != null && a.getAsistencia().getId().equals(s.getId());
    }

    private static BigDecimal repartir(BigDecimal costo, long personas) {
        if (personas <= 0) return BigDecimal.ZERO;
        return costo.divide(REDONDEO.multiply(BigDecimal.valueOf(personas)), 0, RoundingMode.CEILING).multiply(REDONDEO);
    }

    /**
     * Lo que paga cada persona por la cancha, o null si no hay que pagar o no se sabe. Sale en enlaces públicos: sin celebraciones.
     *
     * @param grupoId con qué grupo juega; solo hace falta en un partido entre grupos
     */
    @Transactional(readOnly = true)
    public BigDecimal cuotaDePartido(Convocatoria partido, Long grupoId) {
        return cobros(partido).stream()
                .filter(c -> !CupoService.porGrupos(partido) || c.getGrupo().getId().equals(grupoId))
                .filter(c -> c.getGrupo().getCuentasActivas() && !c.isCerrado())
                .map(c -> cuota(c, aporteRepository.findByCobroIdInOrderByNombreAsc(List.of(c.getId())),
                        quienesVan(List.of(c)).getOrDefault(c.getId(), List.of())))
                .filter(monto -> monto.signum() > 0)
                .findFirst()
                .orElse(null);
    }

    // ── El costo de la cancha ───────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Cobro> cobros(Convocatoria partido) {
        return cobroRepository.findByConvocatoriaIdAndTipoOrderById(partido.getId(), TipoCobro.PARTIDO);
    }

    /** Lo que cuesta la cancha según lo que ya anotó algún grupo, o null. */
    @Transactional(readOnly = true)
    public BigDecimal costoTotal(Convocatoria partido) {
        return cobros(partido).stream().map(Cobro::getCostoTotal).filter(Objects::nonNull).findFirst().orElse(null);
    }

    /** El costo lo puede poner cualquiera de los dos grupos, pero manda el que organiza el partido. */
    @Transactional(readOnly = true)
    public boolean loPusoQuienOrganiza(Convocatoria partido) {
        return cobros(partido).stream().anyMatch(c -> esAnfitrion(partido, c.getGrupo().getId()));
    }

    /** Entre cuántos grupos se reparte la cancha. El rival puede faltar todavía, pero su mitad no la paga el otro. */
    @Transactional(readOnly = true)
    public int partes(Convocatoria partido) {
        return CupoService.porGrupos(partido) ? Math.max(2, equipos(partido).size()) : 1;
    }

    /** Pone el costo de la cancha en este cobro: entero o, en un partido entre grupos, solo la parte del suyo. */
    public void ponerCosto(Cobro cobro, BigDecimal total) {
        Convocatoria partido = cobro.getConvocatoria();
        int partes = partido != null ? partes(partido) : 1;
        if (partes == 1) {
            cobro.setCosto(total);
            cobro.setCostoTotal(null);
            return;
        }
        BigDecimal parte = total.divide(BigDecimal.valueOf(partes), 2, RoundingMode.DOWN);
        // Los centavos que no se pueden partir los pone quien organiza.
        BigDecimal resto = total.subtract(parte.multiply(BigDecimal.valueOf(partes)));
        cobro.setCosto(esAnfitrion(partido, cobro.getGrupo().getId()) ? parte.add(resto) : parte);
        cobro.setCostoTotal(total);
    }

    /** El otro grupo no vuelve a escribir el costo: le llega su parte y la recauda como tiene configurado. */
    public void repartirConRivales(Cobro origen) {
        Convocatoria partido = origen.getConvocatoria();
        if (partido == null || origen.getCostoTotal() == null) return;
        for (Cobro c : cobros(partido)) {
            if (c.getId().equals(origen.getId()) || c.isCerrado()) continue;
            ponerCosto(c, origen.getCostoTotal());
            cobroRepository.save(c);
        }
    }

    /** Al anotar el costo por primera vez, los demás grupos que llevan cuentas tienen ya su parte. */
    public void anotarARivales(Cobro origen) {
        Convocatoria partido = origen.getConvocatoria();
        if (partido == null || origen.getCostoTotal() == null) return;
        for (ConvocatoriaGrupoEquipo e : equipos(partido)) anotarSuParte(partido, e.getGrupo());
    }

    /** Anota la parte de un grupo si lleva cuentas, no la tiene ya y se sabe lo que cuesta la cancha. */
    private void anotarSuParte(Convocatoria partido, Grupo grupo) {
        BigDecimal total = costoTotal(partido);
        if (total == null || !grupo.getCuentasActivas() || cobroDe(partido, grupo.getId()) != null) return;
        Cobro cobro = Cobro.builder().grupo(grupo).tipo(TipoCobro.PARTIDO).convocatoria(partido).nombre(partido.getTitulo())
                .fecha(partido.getFechaHora().toLocalDate()).cajaChica(grupo.getCajaChica()).build();
        ponerCosto(cobro, total);
        cobro.setCuota(cuotaHabitual(cobro));
        cobroRepository.saveAndFlush(cobro);
    }

    /** La cuota de un grupo con caja: la que tiene configurada o la última, si alcanza para su parte. */
    public BigDecimal cuotaHabitual(Cobro cobro) {
        if (!cobro.getCajaChica()) return BigDecimal.ZERO;
        BigDecimal minima = repartir(cobro.getCosto(), previstas(cobro.getConvocatoria(), cobro.getGrupo().getId()));
        BigDecimal suya = cobro.getGrupo().getCuotaPartido() != null ? cobro.getGrupo().getCuotaPartido()
                : cobroRepository.findFirstByGrupoIdAndTipoOrderByIdDesc(cobro.getGrupo().getId(), TipoCobro.PARTIDO)
                        .map(Cobro::getCuota).orElse(BigDecimal.ZERO);
        return suya.max(minima);
    }

    // ── Cambios en quién juega ──────────────────────────────────────────

    public void alEntrarGrupo(Convocatoria partido, Grupo grupo) {
        Cobro suyo = cobroDe(partido, grupo.getId());
        if (suyo == null) {
            anotarSuParte(partido, grupo);
        } else if (suyo.getCostoTotal() == null && !suyo.isCerrado()) {
            // El partido era de todos y ahora es contra otro grupo: solo le toca su parte.
            ponerCosto(suyo, suyo.getCosto());
            cobroRepository.save(suyo);
        }
    }

    public void alSalirGrupo(Convocatoria partido, Long grupoId) {
        Cobro suyo = cobroDe(partido, grupoId);
        if (suyo != null) cajaService.soltar(suyo);
    }

    /** El partido deja de ser entre grupos: quien lo organiza paga la cancha entera. Se llama antes de quitar los equipos. */
    public void alDejarDeSerEntreGrupos(Convocatoria partido) {
        for (Cobro c : cobros(partido)) {
            if (c.getCostoTotal() == null) continue;
            if (!esAnfitrion(partido, c.getGrupo().getId())) {
                cajaService.soltar(c);
            } else if (!c.isCerrado()) {
                c.setCosto(c.getCostoTotal());
                c.setCostoTotal(null);
                cobroRepository.save(c);
            }
        }
    }

    /** Al cambiar cómo recauda el grupo, los partidos por jugar siguen la nueva forma; los jugados se quedan como estaban. */
    public void alConfigurar(Grupo grupo) {
        LocalDateTime ahora = LocalDateTime.now();
        for (Cobro c : cobroRepository.findByGrupoIdInAndTipo(List.of(grupo.getId()), TipoCobro.PARTIDO)) {
            boolean porJugar = c.getConvocatoria() != null && c.getConvocatoria().getFechaHora().isAfter(ahora);
            if (!porJugar || c.isCerrado() || c.getCajaChica().equals(grupo.getCajaChica())) continue;
            c.setCajaChica(grupo.getCajaChica());
            if (grupo.getCajaChica()) c.setCuota(cuotaHabitual(c));
            cobroRepository.save(c);
        }
        for (Convocatoria partido : grupoEquipoRepository.findPartidosPorJugar(grupo.getId(), ahora)) anotarSuParte(partido, grupo);
    }

    // ── Apoyo ───────────────────────────────────────────────────────────

    /** El grupo con el que juega esta persona en un partido entre grupos, o null si aún no se sabe. */
    @Transactional(readOnly = true)
    public Long grupoDe(Convocatoria partido, Long usuarioId) {
        if (usuarioId == null || !CupoService.porGrupos(partido)) return null;
        Long equipoId = asistenciaRepository.findByConvocatoriaIdAndUsuarioId(partido.getId(), usuarioId)
                .map(Asistencia::getBando).map(b -> b.getId()).orElse(null);
        return equipos(partido).stream().filter(e -> e.getEquipo().getId().equals(equipoId)).findFirst()
                .or(() -> grupoEquipoRepository.findParticipatingGroupsForUser(partido.getId(), usuarioId).stream().findFirst())
                .map(e -> e.getGrupo().getId())
                .orElse(null);
    }

    private Cobro cobroDe(Convocatoria partido, Long grupoId) {
        return cobros(partido).stream().filter(c -> c.getGrupo().getId().equals(grupoId)).findFirst().orElse(null);
    }

    private boolean esAnfitrion(Convocatoria partido, Long grupoId) {
        List<ConvocatoriaGrupoEquipo> equipos = equipos(partido);
        return !equipos.isEmpty() && equipos.getFirst().getGrupo().getId().equals(grupoId);
    }

    private List<ConvocatoriaGrupoEquipo> equipos(Convocatoria partido) {
        return grupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(partido.getId());
    }
}
