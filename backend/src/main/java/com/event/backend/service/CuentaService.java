package com.event.backend.service;

import com.event.backend.dto.cuenta.CobroRequest;
import com.event.backend.dto.cuenta.CobroResponse;
import com.event.backend.dto.cuenta.CuentaPartidoResponse;
import com.event.backend.dto.cuenta.CuentasResponse;
import com.event.backend.dto.cuenta.MovimientoRequest;
import com.event.backend.dto.cuenta.MovimientoResponse;
import com.event.backend.dto.cuenta.PagosRequest;
import com.event.backend.dto.cuenta.PersonaCobroResponse;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.model.Aporte;
import com.event.backend.model.Asistencia;
import com.event.backend.model.Cobro;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.EstadoAsistencia;
import com.event.backend.model.EstadoConvocatoria;
import com.event.backend.model.Grupo;
import com.event.backend.model.ModoFormacion;
import com.event.backend.model.MotivoCelebracion;
import com.event.backend.model.MovimientoCaja;
import com.event.backend.model.TipoCobro;
import com.event.backend.model.TipoInvitacion;
import com.event.backend.model.TipoMovimientoCaja;
import com.event.backend.model.Usuario;
import com.event.backend.repository.AporteRepository;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.CobroRepository;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.repository.MovimientoCajaRepository;
import com.event.backend.repository.UsuarioRepository;
import com.event.backend.security.SecurityService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Cuentas de un grupo: quién paga cada partido o evento, qué se recauda y qué queda en la caja chica.
 * Es un registro de quien organiza; la aplicación no mueve dinero.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class CuentaService {

    private final CobroRepository cobroRepository;
    private final AporteRepository aporteRepository;
    private final MovimientoCajaRepository movimientoRepository;
    private final GrupoRepository grupoRepository;
    private final ConvocatoriaRepository convocatoriaRepository;
    private final ConvocatoriaGrupoEquipoRepository convocatoriaGrupoEquipoRepository;
    private final AsistenciaRepository asistenciaRepository;
    private final UsuarioRepository usuarioRepository;
    private final CajaService cajaService;
    private final GrupoService grupoService;
    private final ConvocatoriaAccessService convocatoriaAccessService;
    private final SecurityService securityService;

    // ── Consultar ───────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public CuentasResponse ver(Long grupoId) {
        return resumen(grupoService.cargarVisible(grupoId));
    }

    private CuentasResponse resumen(Grupo grupo) {
        boolean gestiona = grupoService.puedeGestionarMiembros(grupo);
        CuentasResponse.CuentasResponseBuilder builder = CuentasResponse.builder()
                .grupoId(grupo.getId())
                .grupoNombre(grupo.getNombre())
                .activas(grupo.getCuentasActivas())
                .puedeGestionar(gestiona);
        if (!grupo.getCuentasActivas()) return builder.build();

        List<CobroResponse> cobros = toResponses(visibles(cobroRepository.findByGrupoIdOrderByIdDesc(grupo.getId())));
        return builder
                .saldo(cajaService.saldo(grupo.getId()))
                .reservado(cajaService.reservado(grupo.getId()))
                .porCobrar(cobros.stream().map(CobroResponse::getPorCobrar).reduce(BigDecimal.ZERO, BigDecimal::add))
                .cobros(cobros)
                .movimientos(historial(grupo.getId(), cobros))
                .build();
    }

    private List<MovimientoResponse> historial(Long grupoId, List<CobroResponse> cobros) {
        Stream<MovimientoResponse> manuales = movimientoRepository.findByGrupoId(grupoId).stream()
                .map(m -> MovimientoResponse.builder()
                        .id(m.getId())
                        .concepto(m.getConcepto())
                        .fecha(m.getFecha())
                        .monto(m.getTipo() == TipoMovimientoCaja.GASTO ? m.getMonto().negate() : m.getMonto())
                        .autorNombre(m.getAutor() != null ? m.getAutor().getNombre() : null)
                        .build());
        Stream<MovimientoResponse> deCobros = cobros.stream()
                .filter(c -> c.getTipo() != TipoCobro.CELEBRACION)
                .filter(c -> c.getCerradoEn() != null || (c.getTipo() == TipoCobro.FONDO && c.getRecaudado().signum() > 0))
                .map(c -> MovimientoResponse.builder()
                        .cobroId(c.getId())
                        .cobroTipo(c.getTipo())
                        .concepto(c.getNombre())
                        .fecha(c.getCerradoEn() != null ? c.getCerradoEn().toLocalDate() : c.getFecha())
                        .monto(c.getRecaudado().subtract(c.getCosto()))
                        .recaudado(c.getRecaudado())
                        .costo(c.getCosto())
                        .build());
        return Stream.concat(manuales, deCobros)
                .sorted(Comparator.comparing(MovimientoResponse::getFecha)
                        .thenComparing(m -> m.getId() != null ? m.getId() : m.getCobroId())
                        .reversed())
                .toList();
    }

    @Transactional(readOnly = true)
    public CobroResponse verCobro(Long cobroId) {
        Cobro cobro = cargarCobro(cobroId);
        Convocatoria partido = cobro.getConvocatoria();
        // Poder ver un partido público no da acceso a las cuentas del grupo: hay que ser de él o pagar aquí.
        boolean leToca = partido != null && convocatoriaAccessService.canView(partido, securityService.getCurrentUserId()) && leToca(cobro);
        if (!leToca) grupoService.cargarVisible(cobro.getGrupo().getId());
        return detalle(cobro);
    }

    @Transactional(readOnly = true)
    public CuentaPartidoResponse dePartido(Long convocatoriaId) {
        Convocatoria partido = cargarPartido(convocatoriaId);
        Long userId = securityService.getCurrentUserId();
        convocatoriaAccessService.assertCanView(partido, userId);

        CuentaPartidoResponse cuenta = deLaCancha(partido, userId);
        cuenta.setCelebraciones(visibles(cobroRepository.findByConvocatoriaIdOrderById(convocatoriaId)).stream()
                .filter(Cobro::isCelebracion)
                .filter(this::leToca)
                .map(this::detalle)
                .toList());
        return cuenta;
    }

    private CuentaPartidoResponse deLaCancha(Convocatoria partido, Long userId) {
        Long convocatoriaId = partido.getId();
        Cobro cobro = cobroRepository.findByConvocatoriaIdAndTipo(convocatoriaId, TipoCobro.PARTIDO).orElse(null);
        if (cobro != null) {
            return CuentaPartidoResponse.builder()
                    .cobro(cobro.getGrupo().getCuentasActivas() && leToca(cobro) ? detalle(cobro) : null)
                    .cuota(cajaService.cuotaDePartido(convocatoriaId))
                    .grupos(List.of())
                    .build();
        }
        if (partido.getEstado() == EstadoConvocatoria.CANCELADA || !convocatoriaAccessService.canEdit(partido, userId)) {
            return CuentaPartidoResponse.builder().grupos(List.of()).build();
        }
        Set<Long> suyos = grupoIds(partido);
        List<Grupo> candidatos = suyos.isEmpty()
                ? grupoRepository.findByCreadoPorIdOrMiembroId(userId)
                : grupoRepository.findAllById(suyos);
        return CuentaPartidoResponse.builder()
                .grupos(candidatos.stream()
                        .filter(g -> g.getCuentasActivas() && grupoService.puedeGestionarMiembros(g))
                        .map(this::toOpcion)
                        .toList())
                .previstas(previstas(partido, asistenciaRepository.findByConvocatoriaIdInAndEstado(
                        List.of(convocatoriaId), EstadoAsistencia.ASISTIRE).size()))
                .build();
    }

    private CuentaPartidoResponse.Opcion toOpcion(Grupo grupo) {
        Cobro ultimo = cobroRepository.findFirstByGrupoIdAndTipoOrderByIdDesc(grupo.getId(), TipoCobro.PARTIDO).orElse(null);
        return CuentaPartidoResponse.Opcion.builder()
                .id(grupo.getId())
                .nombre(grupo.getNombre())
                .ultimoCosto(ultimo != null ? ultimo.getCosto() : null)
                .ultimaCuota(ultimo != null ? ultimo.getCuota() : null)
                .build();
    }

    /** Lo que le falta por pagar a quien consulta, en todos sus grupos. */
    @Transactional(readOnly = true)
    public List<CobroResponse> pendientes() {
        return toResponses(cobroRepository.findDeUsuario(securityService.getCurrentUserId())).stream()
                .filter(c -> c.getYo() != null && c.getYo().getDebe().signum() > 0)
                .toList();
    }

    // ── Cuentas del grupo ───────────────────────────────────────────────

    /** Dejar de llevar cuentas solo las oculta: al volver a activarlas está todo. */
    public CuentasResponse activar(Long grupoId, boolean activas) {
        Grupo grupo = grupoService.cargarGestionable(grupoId);
        grupo.setCuentasActivas(activas);
        return resumen(grupoRepository.save(grupo));
    }

    public CuentasResponse anotarMovimiento(Long grupoId, MovimientoRequest request) {
        Grupo grupo = cargarConCuentas(grupoId);
        movimientoRepository.save(MovimientoCaja.builder()
                .grupo(grupo)
                .tipo(request.getTipo())
                .monto(request.getMonto())
                .concepto(request.getConcepto().trim())
                .fecha(request.getFecha() != null ? request.getFecha() : LocalDate.now())
                .autor(securityService.getCurrentUser())
                .build());
        return resumen(grupo);
    }

    public CuentasResponse eliminarMovimiento(Long movimientoId) {
        MovimientoCaja movimiento = movimientoRepository.findById(movimientoId)
                .orElseThrow(() -> new NotFoundException("Ese movimiento ya no existe."));
        Grupo grupo = cargarConCuentas(movimiento.getGrupo().getId());
        movimientoRepository.delete(movimiento);
        return resumen(grupo);
    }

    // ── Cobros ──────────────────────────────────────────────────────────

    public CobroResponse crear(Long grupoId, CobroRequest request) {
        if (request.getTipo() == TipoCobro.CELEBRACION) return crearCelebracion(grupoId, request);
        Grupo grupo = cargarConCuentas(grupoId);
        if (request.getTipo() == null) throw new BusinessException("Indica para qué es el dinero.");

        Cobro cobro = Cobro.builder().grupo(grupo).tipo(request.getTipo()).creadoPor(securityService.getCurrentUser()).build();
        if (request.getTipo() == TipoCobro.PARTIDO) {
            Convocatoria partido = partidoParaCobrar(grupo, request.getConvocatoriaId());
            cobro.setConvocatoria(partido);
            cobro.setNombre(partido.getTitulo());
            cobro.setFecha(partido.getFechaHora().toLocalDate());
        }
        aplicar(cobro, request);
        cobro = cobroRepository.save(cobro);
        if (!cobro.isPagaQuienVa()) sincronizarPersonas(cobro, request);
        return detalle(cobro);
    }

    public CobroResponse actualizar(Long cobroId, CobroRequest request) {
        Cobro cobro = cargarParaGestionar(cobroId);
        assertAbierto(cobro);
        aplicar(cobro, request);
        cobro = cobroRepository.save(cobro);
        if (!cobro.isPagaQuienVa()) sincronizarPersonas(cobro, request);
        return detalle(cobro);
    }

    /** No hace falta que el grupo lleve cuentas: una celebración se paga aparte y no toca la caja. */
    private CobroResponse crearCelebracion(Long grupoId, CobroRequest request) {
        Grupo grupo = grupoService.cargarVisible(grupoId);
        Usuario autor = securityService.getCurrentUser();
        if (request.getMotivo() == null) throw new BusinessException("Indica qué celebran.");
        if (request.getFechaEspecial() == null) throw new BusinessException("Indica qué día es.");

        Usuario homenajeado = request.getHomenajeadoId() == null ? null : grupo.getMiembros().stream()
                .filter(m -> m.getId().equals(request.getHomenajeadoId()))
                .findFirst()
                .orElseThrow(() -> new BusinessException("Elige a alguien del grupo."));
        boolean cumpleanos = request.getMotivo() == MotivoCelebracion.CUMPLEANOS;
        if (cumpleanos && homenajeado != null && homenajeado.getId().equals(autor.getId())) {
            throw new BusinessException("Tu cumpleaños lo tiene que organizar otra persona.");
        }
        if (!puedeCelebrar(grupo, request.getHomenajeadoId())) {
            throw new ForbiddenException("Solo quien organiza el grupo puede hacer esto.");
        }

        Cobro cobro = Cobro.builder()
                .grupo(grupo)
                .tipo(TipoCobro.CELEBRACION)
                .motivo(request.getMotivo())
                .homenajeado(homenajeado)
                .fechaEspecial(request.getFechaEspecial())
                .creadoPor(autor)
                .build();
        if (request.getConvocatoriaId() != null) cobro.setConvocatoria(partidoParaCelebrar(grupoId, request.getConvocatoriaId()));
        if (cumpleanos && homenajeado != null
                && cobroRepository.findByGrupoIdInAndTipo(List.of(grupoId), TipoCobro.CELEBRACION).stream()
                        .anyMatch(c -> esDelCumpleanos(c, homenajeado.getId(), request.getFechaEspecial()))) {
            throw new BusinessException("El cumpleaños de " + homenajeado.getNombre() + " ya se está organizando.");
        }
        aplicar(cobro, request);
        Cobro guardado = cobroRepository.save(cobro);
        if (!guardado.isPagaQuienVa()) sincronizarPersonas(guardado, request);
        return detalle(guardado);
    }

    private Convocatoria partidoParaCelebrar(Long grupoId, Long convocatoriaId) {
        Convocatoria partido = cargarPartido(convocatoriaId);
        convocatoriaAccessService.assertCanView(partido, securityService.getCurrentUserId());
        if (partido.getEstado() == EstadoConvocatoria.CANCELADA) {
            throw new BusinessException("Este partido está cancelado.");
        }
        Set<Long> suyos = grupoIds(partido);
        if (!suyos.isEmpty() && !suyos.contains(grupoId)) {
            throw new BusinessException("Este partido es de otro grupo.");
        }
        return partido;
    }

    /** True si ya se organiza ese cumpleaños, aunque la fecha se haya puesto con unos días de diferencia. */
    static boolean esDelCumpleanos(Cobro celebracion, Long usuarioId, LocalDate dia) {
        return celebracion.getMotivo() == MotivoCelebracion.CUMPLEANOS && celebracion.esPara(usuarioId)
                && Math.abs(ChronoUnit.DAYS.between(celebracion.getFechaEspecial(), dia)) < 60;
    }

    /** Organiza quien lleva el grupo o, si nadie más lo lleva que la persona homenajeada, cualquiera del grupo. */
    @Transactional(readOnly = true)
    public boolean puedeCelebrar(Grupo grupo, Long homenajeadoId) {
        Long userId = securityService.getCurrentUserId();
        if (grupoService.puedeGestionarMiembros(grupo)) return true;
        return homenajeadoId != null && !homenajeadoId.equals(userId)
                && grupoService.esMiembro(grupo, userId) && grupoService.organizadorIds(grupo).equals(Set.of(homenajeadoId));
    }

    private void aplicarCelebracion(Cobro cobro, CobroRequest request) {
        Usuario homenajeado = cobro.getHomenajeado();
        boolean esMia = cobro.esPara(securityService.getCurrentUserId());
        boolean cumpleanos = cobro.getMotivo() == MotivoCelebracion.CUMPLEANOS;
        if (request.getNombre() != null && !request.getNombre().isBlank()) {
            cobro.setNombre(request.getNombre().trim());
        } else if (homenajeado != null && cobro.getMotivo() != MotivoCelebracion.OTRO) {
            cobro.setNombre(switch (cobro.getMotivo()) {
                case CUMPLEANOS -> "Cumpleaños de ";
                case CASAMIENTO -> "Casamiento de ";
                default -> "Graduación de ";
            } + homenajeado.getNombre());
        } else if (cobro.getNombre() == null) {
            throw new BusinessException("Ponle un nombre a la celebración.");
        }
        if (request.getFechaEspecial() != null) cobro.setFechaEspecial(request.getFechaEspecial());
        if (cobro.getConvocatoria() != null) cobro.setFecha(cobro.getDia());
        else if (request.getFecha() != null) cobro.setFecha(request.getFecha());
        else if (cobro.getFecha() == null) cobro.setFecha(cobro.getFechaEspecial());
        cobro.setConcepto(request.getConcepto() == null || request.getConcepto().isBlank() ? null : request.getConcepto().trim());
        if (homenajeado == null) cobro.setSorpresa(false);
        else if (cumpleanos) cobro.setSorpresa(true);
        else if (request.getSorpresa() != null) cobro.setSorpresa(request.getSorpresa());
        if (esMia && cobro.getSorpresa()) throw new BusinessException("No puede ser sorpresa para ti.");
    }

    private Convocatoria partidoParaCobrar(Grupo grupo, Long convocatoriaId) {
        if (convocatoriaId == null) throw new BusinessException("Falta el partido.");
        Convocatoria partido = cargarPartido(convocatoriaId);
        if (!convocatoriaAccessService.canEdit(partido, securityService.getCurrentUserId())) {
            throw new ForbiddenException("Solo quien organiza el partido puede poner su costo.");
        }
        if (partido.getEstado() == EstadoConvocatoria.CANCELADA) {
            throw new BusinessException("Este partido está cancelado.");
        }
        Set<Long> suyos = grupoIds(partido);
        if (!suyos.isEmpty() && !suyos.contains(grupo.getId())) {
            throw new BusinessException("Este partido es de otro grupo.");
        }
        if (cobroRepository.findByConvocatoriaIdAndTipo(convocatoriaId, TipoCobro.PARTIDO).isPresent()) {
            throw new BusinessException("Este partido ya tiene su costo anotado.");
        }
        return partido;
    }

    private void aplicar(Cobro cobro, CobroRequest request) {
        boolean fondo = cobro.getTipo() == TipoCobro.FONDO;
        if (cobro.isCelebracion()) {
            aplicarCelebracion(cobro, request);
        } else if (cobro.getTipo() != TipoCobro.PARTIDO) {
            if (request.getNombre() == null || request.getNombre().isBlank()) {
                throw new BusinessException(fondo ? "Ponle un nombre a la recaudación." : "Ponle un nombre al evento.");
            }
            cobro.setNombre(request.getNombre().trim());
            cobro.setFecha(request.getFecha() != null || !fondo ? request.getFecha() : LocalDate.now());
        }
        BigDecimal costo = fondo ? BigDecimal.ZERO : oCero(request.getCosto());
        BigDecimal aporteCaja = cobro.getTipo() == TipoCobro.EVENTO ? oCero(request.getAporteCaja()) : BigDecimal.ZERO;
        // Una celebración puede ser solo un aviso, sin dinero.
        if (!fondo && !cobro.isCelebracion() && costo.signum() == 0) {
            throw new BusinessException("Indica cuánto cuesta.");
        }
        if (aporteCaja.compareTo(costo) > 0) {
            throw new BusinessException("De la caja no puede salir más de lo que cuesta el evento.");
        }
        // Lo que este evento ya tenía reservado vuelve a estar disponible para él.
        BigDecimal propio = cobro.getId() != null ? cobro.getAporteCaja() : BigDecimal.ZERO;
        if (aporteCaja.compareTo(propio) > 0) {
            Long grupoId = cobro.getGrupo().getId();
            BigDecimal disponible = cajaService.saldo(grupoId).subtract(cajaService.reservado(grupoId)).add(propio);
            if (aporteCaja.compareTo(disponible) > 0) {
                throw new BusinessException("En la caja no hay tanto dinero disponible.");
            }
        }
        cobro.setCosto(costo);
        cobro.setCuota(cobro.isCelebracion() && costo.signum() == 0 ? BigDecimal.ZERO : oCero(request.getCuota()));
        cobro.setAporteCaja(aporteCaja);
    }

    /** Deja las personas de un evento o recaudación como la lista recibida. Quien ya pagó no se puede quitar. */
    private void sincronizarPersonas(Cobro cobro, CobroRequest request) {
        if (request.getUsuarioIds() == null && request.getInvitados() == null) return;
        List<Aporte> actuales = aporteRepository.findByCobroIdInOrderByNombreAsc(List.of(cobro.getId()));
        List<Aporte> guardar = new ArrayList<>();
        List<Aporte> quitar = new ArrayList<>();

        if (request.getUsuarioIds() != null) {
            Set<Long> pedidos = new LinkedHashSet<>(request.getUsuarioIds());
            // Nadie paga su propia celebración.
            pedidos.removeIf(cobro::esPara);
            for (Aporte a : actuales) {
                if (a.getUsuario() != null && !pedidos.remove(a.getUsuario().getId())) quitar.add(a);
            }
            // Solo quedan los nuevos, que tienen que estar en el grupo.
            Set<Long> miembros = cobro.getGrupo().getMiembros().stream().map(Usuario::getId).collect(Collectors.toSet());
            if (!miembros.containsAll(pedidos)) {
                throw new BusinessException("Hay personas que no están en el grupo.");
            }
            for (Usuario u : usuarioRepository.findAllById(pedidos)) {
                guardar.add(Aporte.builder().cobro(cobro).usuario(u).nombre(u.getNombre()).build());
            }
        }
        if (request.getInvitados() != null) {
            Map<Long, Aporte> porId = actuales.stream()
                    .filter(a -> a.getUsuario() == null)
                    .collect(Collectors.toMap(Aporte::getId, a -> a));
            for (CobroRequest.Invitado i : request.getInvitados()) {
                Aporte aporte = i.getAporteId() != null ? porId.remove(i.getAporteId()) : null;
                if (aporte == null) aporte = Aporte.builder().cobro(cobro).build();
                aporte.setNombre(i.getNombre().trim());
                guardar.add(aporte);
            }
            quitar.addAll(porId.values());
        }

        String yaPagaron = quitar.stream().filter(a -> a.getPagado().signum() > 0).map(Aporte::getNombre).collect(Collectors.joining(", "));
        if (!yaPagaron.isEmpty()) {
            throw new BusinessException("No se puede quitar a quien ya pagó: " + yaPagaron + ". Anula antes su pago.");
        }
        aporteRepository.deleteAll(quitar);
        aporteRepository.saveAll(guardar);
    }

    public CobroResponse cerrar(Long cobroId, BigDecimal costoFinal) {
        Cobro cobro = cargarParaGestionar(cobroId);
        assertAbierto(cobro);
        if (costoFinal != null && cobro.getTipo() != TipoCobro.FONDO) cobro.setCosto(costoFinal);
        cobro.setCerradoEn(LocalDateTime.now());
        return detalle(cobroRepository.save(cobro));
    }

    public CobroResponse reabrir(Long cobroId) {
        Cobro cobro = cargarParaGestionar(cobroId);
        cobro.setCerradoEn(null);
        return detalle(cobroRepository.save(cobro));
    }

    public void eliminar(Long cobroId) {
        Cobro cobro = cargarParaGestionar(cobroId);
        assertAbierto(cobro);
        if (cajaService.tienePagos(cobro)) {
            throw new BusinessException("Ya hay pagos anotados. Anúlalos antes de eliminarlo.");
        }
        cobroRepository.delete(cobro);
    }

    // ── Pagos ───────────────────────────────────────────────────────────

    /** Vale también con el cobro cerrado: quien paga tarde suma directamente a la caja. */
    public CobroResponse anotarPagos(Long cobroId, List<PagosRequest.Pago> pagos) {
        Cobro cobro = cargarParaGestionar(cobroId);
        List<Aporte> aportes = aporteRepository.findByCobroIdInOrderByNombreAsc(List.of(cobroId));
        List<Asistencia> van = quienesPagan(cobro, quienesVan(List.of(cobro)));
        Usuario autor = securityService.getCurrentUser();
        Set<Aporte> cambiados = new LinkedHashSet<>();
        for (PagosRequest.Pago pago : pagos) {
            Aporte aporte = aporteDe(cobro, pago, aportes, van);
            if (pago.getExento() != null) aporte.setExento(pago.getExento());
            if (pago.getPagado() != null && pago.getPagado().compareTo(aporte.getPagado()) != 0) {
                aporte.setPagado(pago.getPagado());
                aporte.setFechaPago(pago.getPagado().signum() > 0 ? LocalDateTime.now() : null);
                aporte.setRegistradoPor(autor);
            }
            cambiados.add(aporte);
        }
        aporteRepository.saveAll(cambiados);
        return detalle(cobro);
    }

    private Aporte aporteDe(Cobro cobro, PagosRequest.Pago pago, List<Aporte> aportes, List<Asistencia> van) {
        for (Aporte a : aportes) {
            boolean esEste = pago.getAporteId() != null ? pago.getAporteId().equals(a.getId())
                    : pago.getUsuarioId() != null ? pago.getUsuarioId().equals(idDe(a.getUsuario()))
                    : pago.getAsistenciaId() != null && a.getAsistencia() != null && pago.getAsistenciaId().equals(a.getAsistencia().getId());
            if (esEste) return a;
        }
        for (Asistencia s : van) {
            boolean esEste = pago.getAporteId() == null && (pago.getUsuarioId() != null
                    ? pago.getUsuarioId().equals(idDe(s.getUsuario()))
                    : s.getUsuario() == null && s.getId().equals(pago.getAsistenciaId()));
            if (esEste) {
                Aporte nuevo = Aporte.builder()
                        .cobro(cobro)
                        .usuario(s.getUsuario())
                        .asistencia(s.getUsuario() == null ? s : null)
                        .nombre(nombre(s))
                        .build();
                aportes.add(nuevo);
                return nuevo;
            }
        }
        throw new NotFoundException("Esa persona ya no está en la lista.");
    }

    // ── Apoyo ───────────────────────────────────────────────────────────

    private Cobro cargarCobro(Long id) {
        return cobroRepository.findById(id)
                .filter(this::esVisible)
                .orElseThrow(() -> new NotFoundException("Esa cuenta ya no existe."));
    }

    private Cobro cargarParaGestionar(Long id) {
        Cobro cobro = cargarCobro(id);
        if (!gestiona(cobro)) throw new ForbiddenException("Solo quien organiza el grupo puede hacer esto.");
        return cobro;
    }

    /** Una sorpresa no existe para la persona homenajeada. */
    private boolean esVisible(Cobro cobro) {
        return !cobro.esSorpresaPara(securityService.getCurrentUserId()) && (cobro.isCelebracion() || cobro.getGrupo().getCuentasActivas());
    }

    private List<Cobro> visibles(List<Cobro> cobros) {
        return cobros.stream().filter(this::esVisible).toList();
    }

    private boolean gestiona(Cobro cobro) {
        if (grupoService.puedeGestionarMiembros(cobro.getGrupo())) return true;
        Long userId = securityService.getCurrentUserId();
        return cobro.isCelebracion() && userId.equals(idDe(cobro.getCreadoPor())) && grupoService.esMiembro(cobro.getGrupo(), userId);
    }

    private Grupo cargarConCuentas(Long grupoId) {
        Grupo grupo = grupoService.cargarGestionable(grupoId);
        if (!grupo.getCuentasActivas()) throw new BusinessException("Este grupo no lleva cuentas.");
        return grupo;
    }

    private Convocatoria cargarPartido(Long id) {
        return convocatoriaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Convocatoria no encontrada con id: " + id));
    }

    private static void assertAbierto(Cobro cobro) {
        if (cobro.isCerrado()) throw new BusinessException("Esta cuenta ya está cerrada. Vuelve a abrirla para cambiarla.");
    }

    private Set<Long> grupoIds(Convocatoria partido) {
        Set<Long> ids = new HashSet<>(convocatoriaGrupoEquipoRepository.findGrupoIdsByConvocatoriaId(partido.getId()));
        if (partido.getGrupo() != null) ids.add(partido.getGrupo().getId());
        return ids;
    }

    private List<Asistencia> quienesVan(List<Cobro> cobros) {
        List<Long> partidos = cobros.stream().map(Cobro::getConvocatoria).filter(Objects::nonNull).map(Convocatoria::getId).toList();
        return partidos.isEmpty() ? List.of() : asistenciaRepository.findByConvocatoriaIdInAndEstado(partidos, EstadoAsistencia.ASISTIRE);
    }

    /** Una celebración la paga la gente del grupo, no quien vino de fuera a jugar. */
    private static List<Asistencia> quienesPagan(Cobro cobro, List<Asistencia> van) {
        return van.stream()
                .filter(s -> !cobro.esPara(idDe(s.getUsuario())))
                .filter(s -> !cobro.isCelebracion() || !vieneOtraGente(cobro.getConvocatoria()) || esDe(cobro.getGrupo(), s))
                .toList();
    }

    private static boolean vieneOtraGente(Convocatoria partido) {
        return partido != null && (partido.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO
                || (partido.getTipoInvitacion() == TipoInvitacion.ABIERTA && partido.getGrupo() != null));
    }

    private static boolean esDe(Grupo grupo, Asistencia s) {
        return s.getUsuario() != null && grupo.getMiembros().stream().anyMatch(m -> m.getId().equals(s.getUsuario().getId()));
    }

    /** Las cuentas son de la gente del grupo y de quien paga en ellas. */
    private boolean leToca(Cobro cobro) {
        Long userId = securityService.getCurrentUserId();
        if (grupoService.esMiembro(cobro.getGrupo(), userId) || gestiona(cobro)) return true;
        return toResponses(List.of(cobro)).getFirst().getYo() != null;
    }

    /** Entre cuánta gente se reparte una celebración: las plazas del partido menos la de quien se celebra. */
    @Transactional(readOnly = true)
    public int previstasParaCelebrar(Convocatoria partido, Grupo grupo, Long homenajeadoId) {
        boolean soloElGrupo = vieneOtraGente(partido);
        List<Asistencia> van = asistenciaRepository.findByConvocatoriaIdInAndEstado(List.of(partido.getId()), EstadoAsistencia.ASISTIRE).stream()
                .filter(s -> !soloElGrupo || esDe(grupo, s))
                .toList();
        int cupo = partido.getCupoMaximo() != null ? partido.getCupoMaximo() : 0;
        int personas = soloElGrupo ? Math.max(cupo, van.size()) : previstas(partido, van.size());
        if (homenajeadoId == null) return personas;
        int pagan = (int) van.stream().filter(s -> !homenajeadoId.equals(idDe(s.getUsuario()))).count();
        return Math.max(personas - 1, pagan);
    }

    /** Las plazas del partido (por equipos, las de todos) o, si no tiene límite, quienes ya van. */
    private int previstas(Convocatoria partido, int confirmados) {
        int cupo = partido.getCupoMaximo() != null ? partido.getCupoMaximo() : 0;
        if (partido.getModoFormacion() == ModoFormacion.EQUIPOS_POR_GRUPO) {
            // El rival puede faltar todavía, pero la cancha se reparte entre los dos.
            cupo *= Math.max(2, convocatoriaGrupoEquipoRepository.findGrupoIdsByConvocatoriaId(partido.getId()).size());
        }
        return Math.max(cupo, confirmados);
    }

    private CobroResponse detalle(Cobro cobro) {
        boolean gestiona = gestiona(cobro);
        List<Aporte> aportes = aporteRepository.findByCobroIdInOrderByNombreAsc(List.of(cobro.getId()));
        List<Asistencia> van = quienesVan(List.of(cobro));
        List<PersonaCobroResponse> personas = personas(cobro, aportes, van);
        CobroResponse response = toResponse(cobro, personas);
        if (cobro.getConvocatoria() != null) {
            response.setPrevistas(cobro.isCelebracion()
                    ? previstasParaCelebrar(cobro.getConvocatoria(), cobro.getGrupo(), idDe(cobro.getHomenajeado()))
                    : previstas(cobro.getConvocatoria(), van.size()));
        }
        if (gestiona) response.setPersonas(personas);
        return response;
    }

    /** Varios cobros con dos consultas en total. */
    private List<CobroResponse> toResponses(List<Cobro> cobros) {
        if (cobros.isEmpty()) return List.of();
        Map<Long, List<Aporte>> aportes = aporteRepository
                .findByCobroIdInOrderByNombreAsc(cobros.stream().map(Cobro::getId).toList()).stream()
                .collect(Collectors.groupingBy(a -> a.getCobro().getId()));
        Map<Long, List<Asistencia>> van = quienesVan(cobros).stream()
                .collect(Collectors.groupingBy(s -> s.getConvocatoria().getId()));
        return cobros.stream()
                .map(c -> toResponse(c, personas(c,
                        aportes.getOrDefault(c.getId(), List.of()),
                        c.getConvocatoria() != null ? van.getOrDefault(c.getConvocatoria().getId(), List.of()) : List.of())))
                .toList();
    }

    /** En un partido paga quien va; quien pagó y se bajó sigue en la lista, sin deber nada. */
    static List<PersonaCobroResponse> personas(Cobro cobro, List<Aporte> aportes, List<Asistencia> van) {
        if (!cobro.isPagaQuienVa()) {
            return aportes.stream().map(a -> persona(cobro, a, null, true)).toList();
        }
        Map<Long, Aporte> porUsuario = new HashMap<>();
        Map<Long, Aporte> porAsistencia = new HashMap<>();
        for (Aporte a : aportes) {
            if (a.getUsuario() != null) porUsuario.put(a.getUsuario().getId(), a);
            else if (a.getAsistencia() != null) porAsistencia.put(a.getAsistencia().getId(), a);
        }
        List<PersonaCobroResponse> personas = new ArrayList<>();
        Set<Aporte> vistos = new HashSet<>();
        for (Asistencia s : quienesPagan(cobro, van)) {
            Aporte a = s.getUsuario() != null ? porUsuario.get(s.getUsuario().getId()) : porAsistencia.get(s.getId());
            if (a != null) vistos.add(a);
            personas.add(persona(cobro, a, s, true));
        }
        aportes.stream()
                .filter(a -> !vistos.contains(a) && a.getPagado().signum() > 0)
                .forEach(a -> personas.add(persona(cobro, a, null, false)));
        personas.sort(Comparator.comparing(PersonaCobroResponse::getNombre, String.CASE_INSENSITIVE_ORDER));
        return personas;
    }

    private static PersonaCobroResponse persona(Cobro cobro, Aporte a, Asistencia s, boolean participa) {
        Usuario usuario = s != null ? s.getUsuario() : a.getUsuario();
        BigDecimal pagado = a != null ? a.getPagado() : BigDecimal.ZERO;
        boolean exento = a != null && a.getExento();
        // Una recaudación cerrada deja de pedir dinero; un partido o evento cerrado se sigue debiendo.
        boolean seCobra = participa && !exento && !cancelado(cobro) && !(cobro.getTipo() == TipoCobro.FONDO && cobro.isCerrado());
        return PersonaCobroResponse.builder()
                .aporteId(a != null ? a.getId() : null)
                .usuarioId(idDe(usuario))
                .asistenciaId(s != null && usuario == null ? s.getId() : null)
                .nombre(usuario != null ? usuario.getNombre() : s != null ? nombre(s) : a.getNombre())
                .username(usuario != null ? usuario.getUsername() : null)
                .participa(participa)
                .exento(exento)
                .pagado(pagado)
                .debe(seCobra ? cobro.getCuota().subtract(pagado).max(BigDecimal.ZERO) : BigDecimal.ZERO)
                .fechaPago(a != null ? a.getFechaPago() : null)
                .build();
    }

    private CobroResponse toResponse(Cobro c, List<PersonaCobroResponse> personas) {
        Long userId = securityService.getCurrentUserId();
        Convocatoria partido = c.getConvocatoria();
        List<PersonaCobroResponse> pagan = personas.stream().filter(p -> p.getParticipa() && !p.getExento()).toList();
        return CobroResponse.builder()
                .id(c.getId())
                .tipo(c.getTipo())
                .grupoId(c.getGrupo().getId())
                .grupoNombre(c.getGrupo().getNombre())
                .convocatoriaId(partido != null ? partido.getId() : null)
                .motivo(c.getMotivo())
                .fechaEspecial(c.getFechaEspecial())
                .concepto(c.getConcepto())
                .sorpresa(c.getSorpresa())
                .homenajeadoId(idDe(c.getHomenajeado()))
                .homenajeadoNombre(c.getHomenajeado() != null ? c.getHomenajeado().getNombre() : null)
                .nombre(partido != null && !c.isCelebracion() ? partido.getTitulo() : c.getNombre())
                .fecha(c.getDia())
                .cancelado(cancelado(c))
                .costo(c.getCosto())
                .cuota(c.getCuota())
                .aporteCaja(c.getAporteCaja())
                .cerradoEn(c.getCerradoEn())
                .recaudado(personas.stream().map(PersonaCobroResponse::getPagado).reduce(BigDecimal.ZERO, BigDecimal::add))
                .porCobrar(personas.stream().map(PersonaCobroResponse::getDebe).reduce(BigDecimal.ZERO, BigDecimal::add))
                .pagan(pagan.size())
                .alDia((int) pagan.stream().filter(p -> p.getPagado().signum() > 0 && p.getPagado().compareTo(c.getCuota()) >= 0).count())
                .puedeGestionar(gestiona(c))
                .yo(personas.stream().filter(p -> userId.equals(p.getUsuarioId())).findFirst().orElse(null))
                .build();
    }

    private static boolean cancelado(Cobro c) {
        return c.getConvocatoria() != null && c.getConvocatoria().getEstado() == EstadoConvocatoria.CANCELADA;
    }

    private static String nombre(Asistencia s) {
        String nombre = s.getUsuario() != null ? s.getUsuario().getNombre() : s.getNombreExterno();
        return nombre != null ? nombre : "Invitado";
    }

    private static Long idDe(Usuario u) {
        return u != null ? u.getId() : null;
    }

    private static BigDecimal oCero(BigDecimal valor) {
        return valor != null ? valor : BigDecimal.ZERO;
    }
}
