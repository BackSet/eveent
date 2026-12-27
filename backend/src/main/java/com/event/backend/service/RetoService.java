package com.event.backend.service;

import com.event.backend.dto.reto.RetoResponse;
import com.event.backend.dto.reto.RetoResponse.Opcion;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.*;
import com.event.backend.repository.*;
import com.event.backend.security.SecurityService;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Partidos de un grupo contra otro. El grupo que organiza entra al crear el partido; el rival entra cuando alguien que
 * lo organiza acepta, sea porque lo eligieron, porque el partido es público o porque le pasaron el enlace.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class RetoService {

    private static final List<RolGrupo> ORGANIZA = List.of(RolGrupo.CREADOR, RolGrupo.ORGANIZADOR);
    private static final int MIN_LETRAS = 3;

    private final RetoGrupoRepository retoRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final ConvocatoriaGrupoEquipoRepository grupoEquipoRepository;
    private final ConvocatoriaGrupoEquipoService grupoEquipoService;
    private final GrupoRepository grupoRepository;
    private final GrupoJugadorRepository grupoJugadorRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final AsistenciaService asistenciaService;
    private final CupoService cupoService;
    private final CobroPartidoService cobroPartidoService;
    private final AvisoService avisoService;
    private final ConvocatoriaAccessService accessService;
    private final SecurityService securityService;

    // ── Consultar ───────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public RetoResponse ver(Long convocatoriaId) {
        Convocatoria c = cargar(convocatoriaId);
        accessService.assertCanView(c, securityService.getCurrentUserId());
        return resumen(c);
    }

    private RetoResponse resumen(Convocatoria c) {
        if (!CupoService.porGrupos(c)) return new RetoResponse(false, false, List.of(), List.of(), List.of(), false, List.of());
        Long yo = securityService.getCurrentUserId();
        List<ConvocatoriaGrupoEquipo> equipos = equipos(c);
        List<RetoGrupo> retos = retoRepository.findByConvocatoriaIdOrderById(c.getId());
        List<Grupo> mios = gruposQueOrganizo(yo);
        boolean elige = admiteCambios(c) && accessService.canEdit(c, yo);

        List<Grupo> invitados = mios.stream().filter(g -> estado(retos, g) == EstadoReto.PENDIENTE).toList();
        List<Grupo> aceptan = !admiteRespuesta(c) ? List.of()
                : !invitados.isEmpty() ? invitados
                : buscaRival(c, equipos, retos) ? mios.stream().filter(g -> puedeSerRival(g, equipos)).toList()
                : List.of();
        return new RetoResponse(
                equipos.size() < 2,
                elige,
                elige ? conEstado(retos, EstadoReto.PENDIENTE) : List.of(),
                elige ? conEstado(retos, EstadoReto.RECHAZADO) : List.of(),
                // Quien ya organiza el partido elige el rival; no se reta a sí mismo.
                elige && invitados.isEmpty() ? List.of() : opciones(aceptan),
                !invitados.isEmpty(),
                admiteCambios(c) ? equipos.stream().skip(1).map(ConvocatoriaGrupoEquipo::getGrupo)
                        .filter(g -> elige || contiene(mios, g)).map(RetoService::opcion).toList() : List.of());
    }

    @Transactional(readOnly = true)
    public List<RetoResponse.Pendiente> pendientes() {
        return retoRepository.findPorContestar(securityService.getCurrentUserId(), LocalDateTime.now()).stream()
                .map(r -> {
                    Convocatoria c = r.getConvocatoria();
                    return new RetoResponse.Pendiente(c.getId(), c.getTitulo(), c.getFechaHora(), c.getLugar(), c.getCupoMaximo(),
                            equipos(c).stream().findFirst().map(e -> opcion(e.getGrupo())).orElse(null), opcion(r.getGrupo()));
                })
                .toList();
    }

    /** Busca grupos para retar. De los ajenos solo se ve el nombre, quién los lleva y cuántos son. */
    @Transactional(readOnly = true)
    public List<RetoResponse.Rival> buscarRivales(String texto) {
        String limpio = texto == null ? "" : texto.trim();
        if (limpio.length() < MIN_LETRAS) return List.of();
        return grupoRepository.buscarRivales(limpio.replace("!", "!!").replace("%", "!%").replace("_", "!_"), Limit.of(10));
    }

    @Transactional(readOnly = true)
    public List<Opcion> rivalesPendientes(Long convocatoriaId) {
        return conEstado(retoRepository.findByConvocatoriaIdOrderById(convocatoriaId), EstadoReto.PENDIENTE);
    }

    // ── Quién juega ─────────────────────────────────────────────────────

    /** Deja como participantes los grupos de la lista: los que organiza quien la envía entran ya y a los demás se les pide. */
    public void elegirGrupos(Convocatoria c, List<Long> grupoIds) {
        Long yo = securityService.getCurrentUserId();
        Set<Long> pedidos = sinRepetir(grupoIds);
        List<Long> actuales = equipos(c).stream().map(e -> e.getGrupo().getId()).toList();
        if (actuales.isEmpty()) {
            List<Long> ordenados = conAnfitrionPrimero(new ArrayList<>(pedidos));
            pedidos = new LinkedHashSet<>(ordenados);
            sumarGrupo(c, ordenados.getFirst(), false);
        } else if (!pedidos.contains(actuales.getFirst())) {
            throw new BusinessException("El grupo que organiza el partido no se puede cambiar.");
        }
        for (Long id : actuales) {
            if (!pedidos.contains(id)) sacarGrupo(c, id);
        }
        for (RetoGrupo r : retoRepository.findByConvocatoriaIdOrderById(c.getId())) {
            if (r.getEstado() == EstadoReto.PENDIENTE && !pedidos.contains(r.getGrupo().getId())) retoRepository.delete(r);
        }
        for (Long id : pedidos) {
            if (!juega(c, id)) retarOSumar(c, id, organiza(id, yo));
        }
    }

    /** El partido cambia entre "por grupos" y "entre todos": nadie conserva el equipo que tenía. */
    public void quitarEquipos(Convocatoria c) {
        List<Asistencia> gente = asistenciaRepository.findByConvocatoriaId(c.getId());
        for (Asistencia a : gente) {
            a.setBando(null);
            a.setTipoConfirmacion(TipoConfirmacion.TITULAR);
        }
        asistenciaRepository.saveAllAndFlush(gente);
        cobroPartidoService.alDejarDeSerEntreGrupos(c);
        grupoEquipoService.quitarTodos(c.getId());
        retoRepository.deleteAll(retoRepository.findByConvocatoriaIdOrderById(c.getId()));
    }

    /** Grupos de un partido recién creado por una regla. No usa la sesión: lo llama el generador. */
    public void elegirGruposDeRegla(Convocatoria c, ConfiguracionRecurrente regla) {
        Long creador = regla.getCreadoPor().getId();
        List<Long> ids = regla.getGrupoEquipoIds() != null ? regla.getGrupoEquipoIds() : List.of();
        for (Long id : ids) {
            if (!grupoRepository.existsById(id)) continue;
            // Un rival que aceptó la última vez sigue jugando sin tener que contestar cada semana.
            boolean entra = equipos(c).isEmpty() || organiza(id, creador)
                    || retoRepository.findRespuestasEnRegla(regla.getId(), id, Limit.of(1)).contains(EstadoReto.ACEPTADO);
            retarOSumar(c, id, entra);
        }
    }

    /** El grupo que organiza va primero. Solo un superadministrador puede poner un grupo que no lleva. */
    public List<Long> conAnfitrionPrimero(List<Long> grupoIds) {
        Long yo = securityService.getCurrentUserId();
        List<Long> ids = new ArrayList<>(sinRepetir(grupoIds));
        if (ids.isEmpty()) throw new BusinessException("Elige el grupo que juega.");
        Long anfitrion = ids.stream().filter(id -> organiza(id, yo)).findFirst().orElse(null);
        if (anfitrion == null) {
            if (!securityService.isSuperAdmin()) throw new ForbiddenException("Solo puedes usar grupos que organizas.");
            anfitrion = ids.getFirst();
        }
        ids.remove(anfitrion);
        ids.addFirst(anfitrion);
        return ids;
    }

    public RetoResponse retar(Long convocatoriaId, Long grupoId) {
        Convocatoria c = bloquear(convocatoriaId);
        Long yo = securityService.getCurrentUserId();
        assertElige(c, yo);
        if (!admiteCambios(c)) throw new BusinessException("Ya no se puede cambiar el rival de este partido.");
        if (juega(c, grupoId)) throw new BusinessException("Ese grupo ya juega este partido.");
        if (equipos(c).size() >= 2) throw new BusinessException("Este partido ya tiene rival.");
        // Se elige un rival cada vez: pedírselo a otro retira lo anterior.
        for (RetoGrupo r : retoRepository.findByConvocatoriaIdOrderById(convocatoriaId)) {
            if (r.getEstado() == EstadoReto.PENDIENTE && !r.getGrupo().getId().equals(grupoId)) retoRepository.delete(r);
        }
        retarOSumar(c, grupoId, organiza(grupoId, yo));
        return resumen(c);
    }

    public RetoResponse aceptar(Long convocatoriaId, Long grupoId) {
        Convocatoria c = bloquear(convocatoriaId);
        accessService.assertCanView(c, securityService.getCurrentUserId());
        List<RetoGrupo> retos = retoRepository.findByConvocatoriaIdOrderById(convocatoriaId);
        boolean invitado = retos.stream().anyMatch(r -> r.getGrupo().getId().equals(grupoId) && r.getEstado() == EstadoReto.PENDIENTE);
        if (!invitado && !juega(c, grupoId) && !buscaRival(c, equipos(c), retos)) {
            throw new BusinessException(equipos(c).size() >= 2
                    ? "Este partido ya tiene rival." : "Este partido espera la respuesta de otro grupo.");
        }
        aceptar(c, grupoId);
        return resumen(c);
    }

    /** Quien organiza el partido pasó el enlace: vale aunque sea privado o espere a otro grupo. */
    public void aceptarPorEnlace(Invitacion invitacion, Long grupoId) {
        Convocatoria c = bloquear(invitacion.getConvocatoria().getId());
        if (!enlaceBuscaRival(invitacion)) throw new BusinessException("Este partido ya tiene rival.");
        aceptar(c, grupoId);
        for (RetoGrupo r : retoRepository.findByConvocatoriaIdOrderById(c.getId())) {
            if (r.getEstado() == EstadoReto.PENDIENTE) retoRepository.delete(r);
        }
    }

    @Transactional(readOnly = true)
    public boolean enlaceBuscaRival(Invitacion invitacion) {
        Convocatoria c = invitacion.getConvocatoria();
        List<ConvocatoriaGrupoEquipo> equipos = CupoService.porGrupos(c) ? equipos(c) : List.of();
        if (equipos.size() != 1 || !admiteRespuesta(c)) return false;
        Long autor = invitacion.getCreadoPor().getId();
        return autor.equals(c.getCreadoPor().getId()) || organiza(equipos.getFirst().getGrupo().getId(), autor);
    }

    @Transactional(readOnly = true)
    public List<String> nombresDeGrupos(Long convocatoriaId) {
        return grupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(convocatoriaId).stream().map(e -> e.getGrupo().getNombre()).toList();
    }

    @Transactional(readOnly = true)
    public List<Opcion> gruposParaAceptar(Convocatoria c, Long usuarioId) {
        List<ConvocatoriaGrupoEquipo> equipos = equipos(c);
        return gruposQueOrganizo(usuarioId).stream().filter(g -> puedeSerRival(g, equipos)).map(RetoService::opcion).toList();
    }

    private void aceptar(Convocatoria c, Long grupoId) {
        Grupo grupo = cargarQueOrganizo(grupoId);
        if (!admiteRespuesta(c)) throw new BusinessException("Este partido ya no admite rival.");
        if (juega(c, grupoId)) throw new BusinessException("Tu grupo ya juega este partido.");
        sumarGrupo(c, grupoId, true);
        avisoService.avisarCambio(c, "Ya hay rival: " + grupo.getNombre() + ".");
    }

    /** El rival dice que no, o quien organiza lo saca. El grupo que organiza no puede: para eso se cancela el partido. */
    public void retirar(Long convocatoriaId, Long grupoId) {
        Convocatoria c = bloquear(convocatoriaId);
        Long yo = securityService.getCurrentUserId();
        boolean esSuyo = organiza(grupoId, yo);
        if (!esSuyo && !accessService.canEdit(c, yo)) throw new ForbiddenException("Solo quien organiza el grupo puede hacer esto.");
        if (!admiteCambios(c)) throw new BusinessException("Ya no se puede cambiar el rival de este partido.");
        boolean jugaba = juega(c, grupoId);
        if (jugaba && equipos(c).getFirst().getGrupo().getId().equals(grupoId)) {
            throw new BusinessException("Tu grupo organiza este partido. Si no pueden jugar, cancélalo.");
        }
        RetoGrupo reto = retoRepository.findByConvocatoriaIdAndGrupoId(convocatoriaId, grupoId).orElse(null);
        if (!jugaba && (reto == null || reto.getEstado() != EstadoReto.PENDIENTE)) {
            throw new NotFoundException("Ese grupo no está en este partido.");
        }
        String nombre = grupoRepository.findById(grupoId).map(Grupo::getNombre).orElse("El rival");
        if (jugaba) sacarGrupo(c, grupoId);
        if (esSuyo) contestar(c, grupoId, EstadoReto.RECHAZADO);
        else if (reto != null) retoRepository.delete(reto);
        if (jugaba || esSuyo) {
            avisoService.avisarCambio(c, nombre + (jugaba ? " ya no juega este partido." : " no puede jugar.") + " Falta rival.");
        }
    }

    // ── Apoyo ───────────────────────────────────────────────────────────

    private void retarOSumar(Convocatoria c, Long grupoId, boolean entra) {
        if (entra) sumarGrupo(c, grupoId, true);
        else contestar(c, grupoId, EstadoReto.PENDIENTE);
    }

    private void contestar(Convocatoria c, Long grupoId, EstadoReto estado) {
        RetoGrupo reto = retoRepository.findByConvocatoriaIdAndGrupoId(c.getId(), grupoId)
                .orElseGet(() -> RetoGrupo.builder().convocatoria(c).grupo(cargarGrupo(grupoId)).build());
        boolean pendiente = estado == EstadoReto.PENDIENTE;
        reto.setEstado(estado);
        reto.setFechaRespuesta(pendiente ? null : LocalDateTime.now());
        retoRepository.save(reto);
    }

    /** Da su equipo al grupo e invita a su gente. Quien ya iba con el otro equipo se cambia al suyo. */
    private void sumarGrupo(Convocatoria c, Long grupoId, boolean rival) {
        Grupo grupo = cargarGrupo(grupoId);
        grupoEquipoService.agregar(c, grupo);
        if (rival) contestar(c, grupoId, EstadoReto.ACEPTADO);
        for (Usuario u : grupo.getMiembros()) {
            asistenciaRepository.findByConvocatoriaIdAndUsuarioId(c.getId(), u.getId())
                    .filter(a -> a.getBando() != null)
                    .ifPresent(a -> cambiarASuEquipo(c, a));
        }
        asistenciaService.invitar(c, grupo.getMiembros());
        cobroPartidoService.alEntrarGrupo(c, grupo);
    }

    private void cambiarASuEquipo(Convocatoria c, Asistencia a) {
        ConvocatoriaGrupoEquipo suyo = cupoService.equipoPropio(c, a.getUsuario());
        Long antes = a.getBando().getId();
        if (suyo == null || suyo.getEquipo().getId().equals(antes)) return;
        boolean ocupaba = a.getEstado() == EstadoAsistencia.ASISTIRE;
        cupoService.darPlaza(a);
        asistenciaRepository.save(a);
        if (ocupaba) cupoService.ocuparPlazaLibre(c, antes);
    }

    /** Quita el equipo. La gente de fuera que jugaba con él pasa al otro; la del grupo deja el partido. */
    private void sacarGrupo(Convocatoria c, Long grupoId) {
        Set<Long> miembros = new LinkedHashSet<>();
        cargarGrupo(grupoId).getMiembros().forEach(u -> miembros.add(u.getId()));
        cobroPartidoService.alSalirGrupo(c, grupoId);
        Long bandoId = grupoEquipoService.quitar(c.getId(), grupoId);
        for (Asistencia a : asistenciaRepository.findByConvocatoriaId(c.getId())) {
            Usuario u = a.getUsuario();
            boolean esDelOtro = u != null && cupoService.equipoPropio(c, u) != null;
            boolean jugabaAqui = a.getBando() != null && a.getBando().getId().equals(bandoId);
            if (u != null && miembros.contains(u.getId()) && !esDelOtro && !u.getId().equals(c.getCreadoPor().getId())) {
                asistenciaRepository.delete(a);
            } else if (jugabaAqui) {
                a.setBando(null);
                asistenciaRepository.saveAndFlush(a);
                cupoService.darPlaza(a);
                asistenciaRepository.save(a);
            }
        }
        asistenciaRepository.flush();
        grupoEquipoService.borrarEquipo(bandoId);
    }

    private static Set<Long> sinRepetir(List<Long> ids) {
        Set<Long> unicos = new LinkedHashSet<>();
        if (ids != null) ids.stream().filter(Objects::nonNull).forEach(unicos::add);
        return unicos;
    }

    private void assertElige(Convocatoria c, Long yo) {
        if (!CupoService.porGrupos(c)) throw new BusinessException("Este partido no es entre grupos.");
        if (!accessService.canEdit(c, yo)) throw new ForbiddenException("Solo quien organiza el partido elige el rival.");
    }

    /** El partido público sin rival elegido lo puede aceptar cualquier grupo. */
    private static boolean buscaRival(Convocatoria c, List<ConvocatoriaGrupoEquipo> equipos, List<RetoGrupo> retos) {
        return c.getTipoInvitacion() == TipoInvitacion.ABIERTA && equipos.size() == 1
                && retos.stream().noneMatch(r -> r.getEstado() == EstadoReto.PENDIENTE);
    }

    private static boolean admiteCambios(Convocatoria c) {
        return (c.getEstado() == EstadoConvocatoria.ABIERTA || c.getEstado() == EstadoConvocatoria.BORRADOR)
                && !ConvocatoriaScheduleHelper.isEventScheduleInPast(c.getFechaHora(), LocalDateTime.now());
    }

    private static boolean admiteRespuesta(Convocatoria c) {
        return c.getEstado() == EstadoConvocatoria.ABIERTA && admiteCambios(c);
    }

    private static boolean puedeSerRival(Grupo g, List<ConvocatoriaGrupoEquipo> equipos) {
        return equipos.stream().noneMatch(e -> e.getGrupo().getId().equals(g.getId()));
    }

    private List<ConvocatoriaGrupoEquipo> equipos(Convocatoria c) {
        return grupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(c.getId());
    }

    private boolean juega(Convocatoria c, Long grupoId) {
        return equipos(c).stream().anyMatch(e -> e.getGrupo().getId().equals(grupoId));
    }

    private boolean organiza(Long grupoId, Long usuarioId) {
        return grupoJugadorRepository.existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(grupoId, usuarioId, ORGANIZA);
    }

    private List<Grupo> gruposQueOrganizo(Long usuarioId) {
        return grupoRepository.findByCreadoPorIdOrMiembroId(usuarioId).stream()
                .filter(g -> organiza(g.getId(), usuarioId))
                .sorted(Comparator.comparing(Grupo::getNombre))
                .toList();
    }

    private Grupo cargarQueOrganizo(Long grupoId) {
        Grupo grupo = cargarGrupo(grupoId);
        if (!organiza(grupoId, securityService.getCurrentUserId())) {
            throw new ForbiddenException("Solo quien organiza el grupo puede aceptar por él.");
        }
        return grupo;
    }

    private Grupo cargarGrupo(Long id) {
        return grupoRepository.findById(id).orElseThrow(() -> new NotFoundException("Grupo no encontrado con id: " + id));
    }

    private Convocatoria cargar(Long id) {
        return convocatoriaRepository.findById(id).orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));
    }

    private Convocatoria bloquear(Long id) {
        return convocatoriaRepository.bloquear(id).orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));
    }

    private static EstadoReto estado(List<RetoGrupo> retos, Grupo g) {
        return retos.stream().filter(r -> r.getGrupo().getId().equals(g.getId())).map(RetoGrupo::getEstado).findFirst().orElse(null);
    }

    private static List<Opcion> conEstado(List<RetoGrupo> retos, EstadoReto estado) {
        return retos.stream().filter(r -> r.getEstado() == estado).map(r -> opcion(r.getGrupo())).toList();
    }

    private static boolean contiene(List<Grupo> grupos, Grupo g) {
        return grupos.stream().anyMatch(x -> x.getId().equals(g.getId()));
    }

    private static List<Opcion> opciones(List<Grupo> grupos) {
        return grupos.stream().map(RetoService::opcion).toList();
    }

    private static Opcion opcion(Grupo g) {
        return new Opcion(g.getId(), g.getNombre());
    }
}
