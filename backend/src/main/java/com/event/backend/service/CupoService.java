package com.event.backend.service;

import com.event.backend.exception.BusinessException;
import com.event.backend.model.*;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import com.event.backend.util.ConvocatoriaScheduleHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

/**
 * Quién ocupa cada plaza de un partido: cupo, lista de espera y equipo de cada grupo.
 * En un partido público de un grupo entra cualquiera, pero la gente del grupo tiene prioridad: si está lleno, ocupa la
 * plaza de la última persona de fuera, que pasa a la espera. A quien no tiene cuenta no se le quita la plaza, porque
 * no se enteraría.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class CupoService {

    private final AsistenciaRepository asistenciaRepository;
    private final ConvocatoriaGrupoEquipoRepository grupoEquipoRepository;

    /** Da plaza a quien confirma o, si no queda, lo pone en espera. No guarda la asistencia. */
    public void darPlaza(Asistencia a) {
        Convocatoria c = a.getConvocatoria();
        if (!porGrupos(c)) {
            boolean lleno = plazas(c) <= asistenciaRepository.countByConvocatoriaIdAndEstado(c.getId(), EstadoAsistencia.ASISTIRE);
            boolean espera = lleno && "LISTA_ESPERA".equals(c.getManejoExcedente()) && !cederPlaza(a, c.getGrupo(), null);
            a.setEstado(espera ? EstadoAsistencia.LISTA_ESPERA : EstadoAsistencia.ASISTIRE);
            return;
        }
        if (a.getUsuario() == null) {
            throw new BusinessException("Los invitados externos no pueden confirmar en convocatorias por grupos.");
        }
        ConvocatoriaGrupoEquipo destino = equipoPara(a);
        boolean lleno = plazas(c) <= titulares(destino);
        boolean espera = lleno && !cederPlaza(a, destino.getGrupo(), destino.getEquipo().getId());
        a.setBando(destino.getEquipo());
        a.setTipoConfirmacion(espera ? TipoConfirmacion.ESPERA : TipoConfirmacion.TITULAR);
        a.setEstado(espera ? EstadoAsistencia.LISTA_ESPERA : EstadoAsistencia.ASISTIRE);
    }

    /** Deja de ir: en un partido entre grupos tampoco sigue en su equipo. */
    public void dejarEquipo(Asistencia a) {
        if (porGrupos(a.getConvocatoria())) {
            a.setBando(null);
            a.setTipoConfirmacion(TipoConfirmacion.TITULAR);
        }
    }

    /** Alguien que ocupaba plaza la ha dejado: entra el siguiente de la espera. */
    public void ocuparPlazaLibre(Convocatoria c, Long bandoId) {
        List<Asistencia> espera;
        Grupo grupo = c.getGrupo();
        if (porGrupos(c)) {
            if (bandoId == null || plazas(c) <= asistenciaRepository.countByConvocatoriaIdAndBandoIdAndTipoConfirmacion(
                    c.getId(), bandoId, TipoConfirmacion.TITULAR)) return;
            espera = asistenciaRepository.findByConvocatoriaIdAndBandoIdAndTipoConfirmacionOrderByFechaRespuestaAsc(
                    c.getId(), bandoId, TipoConfirmacion.ESPERA);
            grupo = grupoDe(c, bandoId);
        } else {
            if (plazas(c) <= asistenciaRepository.countByConvocatoriaIdAndEstado(c.getId(), EstadoAsistencia.ASISTIRE)) return;
            espera = asistenciaRepository.findByConvocatoriaIdAndEstado(c.getId(), EstadoAsistencia.LISTA_ESPERA);
        }
        espera.stream().min(orden(c, grupo)).ifPresent(siguiente -> {
            siguiente.setEstado(EstadoAsistencia.ASISTIRE);
            siguiente.setTipoConfirmacion(TipoConfirmacion.TITULAR);
            siguiente.setFechaRespuesta(LocalDateTime.now());
            asistenciaRepository.save(siguiente);
        });
    }

    /** Tras cambiar el cupo o los grupos: da equipo a quien no lo tiene y llena las plazas libres desde la espera. */
    public void recolocar(Convocatoria c) {
        List<Asistencia> van = asistenciaRepository.findByConvocatoriaId(c.getId()).stream()
                .filter(a -> a.getEstado() == EstadoAsistencia.ASISTIRE || a.getEstado() == EstadoAsistencia.LISTA_ESPERA)
                .sorted(Comparator.comparing((Asistencia a) -> a.getEstado() != EstadoAsistencia.ASISTIRE).thenComparing(FECHA))
                .toList();
        if (porGrupos(c)) {
            for (Asistencia a : van) {
                if (a.getBando() == null && a.getUsuario() != null) {
                    darPlaza(a);
                    asistenciaRepository.save(a);
                }
            }
            for (ConvocatoriaGrupoEquipo e : grupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(c.getId())) {
                llenar(c, e.getEquipo().getId(), plazas(c) - titulares(e));
            }
        } else {
            llenar(c, null, plazas(c) - van.stream().filter(a -> a.getEstado() == EstadoAsistencia.ASISTIRE).count());
        }
    }

    private void llenar(Convocatoria c, Long bandoId, long libres) {
        long enEspera = asistenciaRepository.countByConvocatoriaIdAndEstado(c.getId(), EstadoAsistencia.LISTA_ESPERA);
        for (long i = 0; i < Math.min(libres, enEspera); i++) ocuparPlazaLibre(c, bandoId);
    }

    /** Orden para repartir plazas: antes la gente del grupo si el partido es público, y luego por llegada. */
    public Comparator<Asistencia> orden(Convocatoria c, Grupo grupo) {
        boolean prioridad = tienePrioridad(c, grupo);
        return Comparator.comparing((Asistencia a) -> prioridad && !esDe(grupo, a.getUsuario())).thenComparing(FECHA);
    }

    /** Orden para volver a repartir las plazas de un partido sin equipos por grupo. */
    public Comparator<Asistencia> ordenDeReparto(Convocatoria c) {
        if (!tienePrioridad(c, c.getGrupo())) return FECHA;
        // Quien ya tiene plaza la conserva: si no, volvería a entrar alguien de fuera que la había cedido.
        return Comparator.comparing((Asistencia a) -> a.getEstado() != EstadoAsistencia.ASISTIRE).thenComparing(orden(c, c.getGrupo()));
    }

    /** Las plazas de todo el partido, sumando los dos equipos si es entre grupos. 0 = sin límite. */
    @Transactional(readOnly = true)
    public int plazasTotales(Convocatoria c) {
        int cupo = c.getCupoMaximo() != null ? c.getCupoMaximo() : 0;
        return porGrupos(c) ? cupo * (int) Math.max(2, grupoEquipoRepository.countByConvocatoriaId(c.getId())) : cupo;
    }

    /** El equipo del grupo de esta persona, si alguno de los grupos que juegan es el suyo. */
    @Transactional(readOnly = true)
    public ConvocatoriaGrupoEquipo equipoPropio(Convocatoria c, Usuario usuario) {
        return grupoEquipoRepository.findParticipatingGroupsForUser(c.getId(), usuario.getId()).stream().findFirst().orElse(null);
    }

    // ── Apoyo ───────────────────────────────────────────────────────────

    private static final Comparator<Asistencia> FECHA =
            Comparator.comparing(Asistencia::getFechaRespuesta, Comparator.nullsLast(Comparator.naturalOrder()));

    static boolean porGrupos(Convocatoria c) {
        return c != null && c.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO;
    }

    private static long plazas(Convocatoria c) {
        return c.getCupoMaximo() != null && c.getCupoMaximo() > 0 ? c.getCupoMaximo() : Integer.MAX_VALUE;
    }

    private long titulares(ConvocatoriaGrupoEquipo e) {
        return asistenciaRepository.countByConvocatoriaIdAndBandoIdAndTipoConfirmacion(
                e.getConvocatoria().getId(), e.getEquipo().getId(), TipoConfirmacion.TITULAR);
    }

    private Grupo grupoDe(Convocatoria c, Long bandoId) {
        return grupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(c.getId()).stream()
                .filter(e -> e.getEquipo().getId().equals(bandoId))
                .map(ConvocatoriaGrupoEquipo::getGrupo)
                .findFirst().orElse(null);
    }

    /** Juega con su grupo; si no es de ninguno, con quien le invitó; y si no, donde haya menos gente. */
    private ConvocatoriaGrupoEquipo equipoPara(Asistencia a) {
        Convocatoria c = a.getConvocatoria();
        ConvocatoriaGrupoEquipo propio = equipoPropio(c, a.getUsuario());
        if (propio == null && a.getInvitacion() != null) propio = equipoPropio(c, a.getInvitacion().getCreadoPor());
        if (propio != null) return propio;
        return grupoEquipoRepository.findByConvocatoriaIdOrderByOrdenAsc(c.getId()).stream()
                .min(Comparator.comparingLong(this::titulares))
                .orElseThrow(() -> new BusinessException("Este partido todavía no tiene grupos."));
    }

    private static boolean tienePrioridad(Convocatoria c, Grupo grupo) {
        return grupo != null && c.getTipoInvitacion() == TipoInvitacion.ABIERTA;
    }

    private static boolean esDe(Grupo grupo, Usuario usuario) {
        return usuario != null && grupo.getMiembros().stream().anyMatch(m -> m.getId().equals(usuario.getId()));
    }

    /** La última persona de fuera pasa a la espera para que entre alguien del grupo. False si no hay a quién mover. */
    private boolean cederPlaza(Asistencia entra, Grupo grupo, Long bandoId) {
        Convocatoria c = entra.getConvocatoria();
        if (!tienePrioridad(c, grupo) || !esDe(grupo, entra.getUsuario())) return false;
        // Con las confirmaciones cerradas la gente ya cuenta con su plaza.
        if (ConvocatoriaScheduleHelper.isInscripcionCerrada(c, LocalDateTime.now())) return false;
        Asistencia sale = asistenciaRepository.findByConvocatoriaIdAndEstado(c.getId(), EstadoAsistencia.ASISTIRE).stream()
                .filter(a -> !Objects.equals(a.getId(), entra.getId()))
                .filter(a -> bandoId == null || a.getBando() != null && bandoId.equals(a.getBando().getId()))
                .filter(a -> a.getUsuario() != null && !a.getUsuario().getId().equals(c.getCreadoPor().getId()) && !esDe(grupo, a.getUsuario()))
                .max(FECHA)
                .orElse(null);
        if (sale == null) return false;
        sale.setEstado(EstadoAsistencia.LISTA_ESPERA);
        if (bandoId == null) sale.setBando(null);
        else sale.setTipoConfirmacion(TipoConfirmacion.ESPERA);
        asistenciaRepository.save(sale);
        return true;
    }
}
