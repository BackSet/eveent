package com.event.backend.service;

import com.event.backend.config.RecurrenciaScheduler;
import com.event.backend.dto.asistencia.AsistenciaRequest;
import com.event.backend.dto.asistencia.AsistenciaResponse;
import com.event.backend.dto.asistencia.AsistenciaUpdateRequest;
import com.event.backend.dto.convocatoria.ConvocatoriaRequest;
import com.event.backend.dto.convocatoria.ConvocatoriaResponse;
import com.event.backend.dto.cuenta.ActivarCuentasRequest;
import com.event.backend.dto.cuenta.CobroRequest;
import com.event.backend.dto.cuenta.CobroResponse;
import com.event.backend.dto.cuenta.CuentaPartidoResponse;
import com.event.backend.dto.cuenta.PagosRequest;
import com.event.backend.dto.cuenta.PersonaCobroResponse;
import com.event.backend.dto.invitacion.InvitacionPublicaResponse;
import com.event.backend.dto.reto.RetoResponse;
import com.event.backend.dto.reto.RetoResponse.Opcion;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.model.*;
import com.event.backend.security.UserDetailsImpl;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Retos entre grupos, partidos públicos y privados y prioridad del grupo. Contra la base de datos real; todo se deshace al terminar. */
@SpringBootTest
@Transactional
class PartidosEntreGruposTest {

    @Autowired ConvocatoriaService convocatorias;
    @Autowired AsistenciaService asistencias;
    @Autowired RetoService retos;
    @Autowired InvitacionService invitaciones;
    @Autowired CuentaService cuentas;
    @Autowired RecurrenciaScheduler generador;
    @Autowired EntityManager em;

    private Usuario ana;
    private Usuario beto;
    private Usuario caro;
    private Usuario raul;
    private Usuario rosa;
    private Usuario suelto;
    private Usuario otroSuelto;
    private Grupo lunes;
    private Grupo tigres;
    private Deporte futbol;

    @BeforeEach
    void setUp() {
        ana = usuario("Ana");
        beto = usuario("Beto");
        caro = usuario("Caro");
        raul = usuario("Raúl");
        rosa = usuario("Rosa");
        suelto = usuario("Suelto");
        otroSuelto = usuario("Otro suelto");
        lunes = grupo("Los Lunes", ana, beto, caro);
        tigres = grupo("Los Tigres", raul, rosa);
        futbol = Deporte.builder().nombre("Deporte " + System.nanoTime()).esPorEquipos(true).build();
        em.persist(futbol);
        entrarComo(ana);
    }

    @AfterEach
    void salir() {
        SecurityContextHolder.clearContext();
    }

    private Usuario usuario(String nombre) {
        Usuario u = Usuario.builder().nombre(nombre).email("u" + System.nanoTime() + "@prueba.test").build();
        em.persist(u);
        return u;
    }

    private Grupo grupo(String nombre, Usuario organizador, Usuario... otros) {
        List<Usuario> miembros = new ArrayList<>(List.of(organizador));
        miembros.addAll(List.of(otros));
        Grupo g = Grupo.builder().nombre(nombre + " " + System.nanoTime()).creadoPor(organizador).miembros(miembros).cuentasActivas(true).build();
        em.persist(g);
        em.flush();
        em.createNativeQuery("UPDATE grupo_jugadores SET rol_grupo = 'CREADOR' WHERE grupo_id = :g AND usuario_id = :u")
                .setParameter("g", g.getId()).setParameter("u", organizador.getId()).executeUpdate();
        return g;
    }

    private void entrarComo(Usuario u, String... masPermisos) {
        em.flush();
        List<String> permisos = new ArrayList<>(List.of("ver_grupos", "ver_convocatorias", "crear_convocatorias"));
        permisos.addAll(List.of(masPermisos));
        UserDetailsImpl detalles = new UserDetailsImpl(u, List.of(), permisos);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(detalles, null, detalles.getAuthorities()));
    }

    private ConvocatoriaRequest.ConvocatoriaRequestBuilder partido(TipoInvitacion tipo, int cupo) {
        return ConvocatoriaRequest.builder().titulo("Fútbol").deporteId(futbol.getId()).fechaHora(LocalDateTime.now().plusDays(3))
                .estado(EstadoConvocatoria.ABIERTA).tipoInvitacion(tipo).cupoMaximo(cupo);
    }

    private Long entreGrupos(TipoInvitacion tipo, int porEquipo, Long... grupos) {
        return convocatorias.create(partido(tipo, porEquipo).modoFormacion(ModoFormacion.EQUIPOS_POR_GRUPO)
                .grupoEquipoIds(List.of(grupos)).build()).getId();
    }

    private AsistenciaResponse voy(Usuario u, Long partidoId) {
        entrarComo(u);
        AsistenciaResponse r = asistencias.create(AsistenciaRequest.builder().convocatoriaId(partidoId).estado("ASISTIRE").build());
        em.flush();
        return r;
    }

    private EstadoAsistencia estado(Usuario u, Long partidoId) {
        em.flush();
        em.clear();
        return em.createQuery("SELECT a.estado FROM Asistencia a WHERE a.convocatoria.id = :c AND a.usuario.id = :u", EstadoAsistencia.class)
                .setParameter("c", partidoId).setParameter("u", u.getId()).getResultStream().findFirst().orElse(null);
    }

    private String equipo(Usuario u, Long partidoId) {
        em.flush();
        em.clear();
        return em.createQuery("SELECT b.nombre FROM Asistencia a JOIN a.bando b WHERE a.convocatoria.id = :c AND a.usuario.id = :u", String.class)
                .setParameter("c", partidoId).setParameter("u", u.getId()).getResultStream().findFirst().orElse(null);
    }

    // ── El reto ─────────────────────────────────────────────────────────

    @Test
    void elRivalJuegaCuandoSuOrganizadorAcepta() {
        Long id = entreGrupos(TipoInvitacion.GRUPO, 7, lunes.getId(), tigres.getId());

        ConvocatoriaResponse antes = convocatorias.findById(id);
        assertThat(antes.getFaltaRival()).isTrue();
        assertThat(antes.getRivalesPendientes()).extracting(Opcion::id).containsExactly(tigres.getId());
        assertThat(estado(beto, id)).isEqualTo(EstadoAsistencia.PENDIENTE);
        assertThat(estado(rosa, id)).isNull();

        // Hasta que acepte, solo lo ve quien organiza el grupo retado.
        entrarComo(rosa);
        assertThatThrownBy(() -> convocatorias.findById(id)).isInstanceOf(ForbiddenException.class);
        assertThat(retos.pendientes()).isEmpty();
        entrarComo(raul);
        assertThat(retos.pendientes()).extracting(RetoResponse.Pendiente::convocatoriaId).containsExactly(id);
        assertThat(retos.ver(id).puedoAceptarCon()).extracting(Opcion::id).containsExactly(tigres.getId());

        retos.aceptar(id, tigres.getId());
        assertThat(estado(rosa, id)).isEqualTo(EstadoAsistencia.PENDIENTE);
        assertThat(retos.pendientes()).isEmpty();
        assertThat(convocatorias.findById(id).getFaltaRival()).isFalse();

        voy(rosa, id);
        voy(beto, id);
        assertThat(equipo(rosa, id)).isEqualTo(tigres.getNombre());
        assertThat(equipo(beto, id)).isEqualTo(lunes.getNombre());
    }

    @Test
    void cadaEquipoTieneSuCupoYSuEspera() {
        Long id = entreGrupos(TipoInvitacion.GRUPO, 1, lunes.getId(), tigres.getId());
        entrarComo(raul);
        retos.aceptar(id, tigres.getId());

        assertThat(voy(ana, id).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);
        assertThat(voy(beto, id).getEstado()).isEqualTo(EstadoAsistencia.LISTA_ESPERA);
        assertThat(voy(rosa, id).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);

        entrarComo(ana);
        asistencias.create(AsistenciaRequest.builder().convocatoriaId(id).estado("NO_ASISTIRE").build());
        assertThat(estado(beto, id)).isEqualTo(EstadoAsistencia.ASISTIRE);
        assertThat(estado(rosa, id)).isEqualTo(EstadoAsistencia.ASISTIRE);
    }

    @Test
    void elRivalPuedeDecirQueNoYQuienOrganizaEligeOtro() {
        Grupo leones = grupo("Los Leones", suelto);
        Long id = entreGrupos(TipoInvitacion.GRUPO, 7, lunes.getId(), tigres.getId());
        entrarComo(raul);
        retos.retirar(id, tigres.getId());

        entrarComo(ana);
        assertThat(retos.ver(id).rechazaron()).extracting(Opcion::id).containsExactly(tigres.getId());
        retos.retar(id, leones.getId());
        assertThat(retos.ver(id).esperando()).extracting(Opcion::id).containsExactly(leones.getId());
        entrarComo(raul);
        assertThatThrownBy(() -> retos.aceptar(id, tigres.getId())).isInstanceOf(ForbiddenException.class);
        entrarComo(suelto);
        retos.aceptar(id, leones.getId());
        assertThat(convocatorias.findById(id).getGruposEquipo()).hasSize(2);
    }

    @Test
    void siElRivalSeBajaSuGenteSaleYFaltaRival() {
        Long id = entreGrupos(TipoInvitacion.ABIERTA, 3, lunes.getId());
        entrarComo(raul);
        retos.aceptar(id, tigres.getId());
        voy(rosa, id);
        voy(beto, id);
        voy(suelto, id);
        entrarComo(raul);
        retos.retirar(id, tigres.getId());

        assertThat(estado(rosa, id)).isNull();
        assertThat(estado(suelto, id)).isEqualTo(EstadoAsistencia.ASISTIRE);
        assertThat(equipo(suelto, id)).isEqualTo(lunes.getNombre());
        entrarComo(ana);
        assertThat(convocatorias.findById(id).getFaltaRival()).isTrue();
        assertThatThrownBy(() -> retos.retirar(id, lunes.getId())).isInstanceOf(BusinessException.class);
    }

    @Test
    void unPartidoPublicoLoAceptaElPrimerGrupo() {
        Grupo leones = grupo("Los Leones", suelto);
        Long id = entreGrupos(TipoInvitacion.ABIERTA, 7, lunes.getId());
        entrarComo(beto);
        assertThat(retos.ver(id).puedoAceptarCon()).isEmpty();
        entrarComo(raul);
        assertThat(retos.ver(id).puedoAceptarCon()).extracting(Opcion::id).containsExactly(tigres.getId());
        retos.aceptar(id, tigres.getId());
        entrarComo(suelto);
        assertThatThrownBy(() -> retos.aceptar(id, leones.getId())).isInstanceOf(BusinessException.class);
    }

    @Test
    void conElEnlaceDeQuienOrganizaAceptaUnGrupoAunqueSeaPrivado() {
        Long id = entreGrupos(TipoInvitacion.GRUPO, 7, lunes.getId());
        String token = invitaciones.crear(id, null).getToken();
        entrarComo(raul);
        assertThatThrownBy(() -> convocatorias.findById(id)).isInstanceOf(ForbiddenException.class);
        InvitacionPublicaResponse enlace = invitaciones.ver(token);
        assertThat(enlace.getBuscaRival()).isTrue();
        assertThat(enlace.getCupoMaximo()).isEqualTo(14);
        assertThat(enlace.getPuedoAceptarCon()).extracting(Opcion::id).containsExactly(tigres.getId());

        invitaciones.aceptarReto(token, tigres.getId());
        assertThat(convocatorias.findById(id).getFaltaRival()).isFalse();
        assertThat(invitaciones.ver(token).getBuscaRival()).isFalse();
    }

    @Test
    void elPermisoDeOrganizadorNoAbreLosPartidosPrivadosDeOtros() {
        Long privado = convocatorias.create(partido(TipoInvitacion.GRUPO, 10).grupoId(lunes.getId()).build()).getId();
        Long publico = convocatorias.create(partido(TipoInvitacion.ABIERTA, 10).build()).getId();

        entrarComo(suelto, "editar_convocatorias", "cancelar_convocatorias");
        assertThatThrownBy(() -> convocatorias.findById(privado)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> convocatorias.cancelar(privado)).isInstanceOf(ForbiddenException.class);
        assertThat(convocatorias.findAll()).extracting(c -> c.getId()).contains(publico).doesNotContain(privado);
    }

    @Test
    void quienOrganizaElRivalSoloGestionaASuGente() {
        Long id = entreGrupos(TipoInvitacion.GRUPO, 7, lunes.getId(), tigres.getId());
        entrarComo(raul);
        retos.aceptar(id, tigres.getId());
        Long deBeto = voy(beto, id).getId();
        Long deRosa = voy(rosa, id).getId();

        entrarComo(raul);
        AsistenciaUpdateRequest noVa = AsistenciaUpdateRequest.builder().estado(EstadoAsistencia.NO_ASISTIRE).build();
        assertThatThrownBy(() -> asistencias.update(deBeto, noVa)).isInstanceOf(ForbiddenException.class);
        asistencias.update(deRosa, noVa);
        assertThat(estado(rosa, id)).isEqualTo(EstadoAsistencia.NO_ASISTIRE);
        assertThatThrownBy(() -> convocatorias.update(id, ConvocatoriaRequest.builder().titulo("Otro").build()))
                .isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> retos.retirar(id, lunes.getId())).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void editarElPartidoNoTocaLosEquiposYPuedeDejarDeSerEntreGrupos() {
        Long id = entreGrupos(TipoInvitacion.GRUPO, 7, lunes.getId(), tigres.getId());
        entrarComo(raul);
        retos.aceptar(id, tigres.getId());
        voy(rosa, id);
        entrarComo(ana);
        convocatorias.update(id, ConvocatoriaRequest.builder().titulo("Clásico").grupoEquipoIds(List.of(lunes.getId(), tigres.getId())).build());
        assertThat(equipo(rosa, id)).isEqualTo(tigres.getNombre());

        convocatorias.update(id, ConvocatoriaRequest.builder().modoFormacion(ModoFormacion.BALANCEADO)
                .tipoInvitacion(TipoInvitacion.GRUPO).grupoId(lunes.getId()).build());
        assertThat(equipo(rosa, id)).isNull();
        assertThat(convocatorias.findById(id).getGruposEquipo()).isEmpty();
        assertThat(convocatorias.findById(id).getFaltaRival()).isFalse();
    }

    @Test
    void noSePuedeAbrirUnPartidoEnNombreDeUnGrupoAjeno() {
        assertThatThrownBy(() -> entreGrupos(TipoInvitacion.GRUPO, 7, tigres.getId())).isInstanceOf(ForbiddenException.class);
    }

    // ── Público y privado ───────────────────────────────────────────────

    @Test
    void enUnPartidoPublicoElGrupoTienePrioridad() {
        Long id = convocatorias.create(partido(TipoInvitacion.ABIERTA, 3).grupoId(lunes.getId()).build()).getId();
        assertThat(estado(beto, id)).isEqualTo(EstadoAsistencia.PENDIENTE);

        voy(ana, id);
        assertThat(voy(suelto, id).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);
        assertThat(voy(otroSuelto, id).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);
        // Lleno: quien es del grupo ocupa la plaza de la última persona de fuera.
        assertThat(voy(beto, id).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);
        assertThat(estado(otroSuelto, id)).isEqualTo(EstadoAsistencia.LISTA_ESPERA);
        assertThat(estado(suelto, id)).isEqualTo(EstadoAsistencia.ASISTIRE);
        assertThat(voy(caro, id).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);
        // Ya es todo gente del grupo: nadie más desplaza a nadie.
        assertThat(voy(raul, id).getEstado()).isEqualTo(EstadoAsistencia.LISTA_ESPERA);

        entrarComo(caro);
        asistencias.create(AsistenciaRequest.builder().convocatoriaId(id).estado("NO_ASISTIRE").build());
        assertThat(estado(suelto, id)).isEqualTo(EstadoAsistencia.ASISTIRE);
        assertThat(estado(otroSuelto, id)).isEqualTo(EstadoAsistencia.LISTA_ESPERA);
    }

    @Test
    void enUnPrivadoOConLasConfirmacionesCerradasNadiePierdeSuPlaza() {
        Long id = convocatorias.create(partido(TipoInvitacion.ABIERTA, 1).grupoId(lunes.getId()).build()).getId();
        voy(suelto, id);
        em.createQuery("UPDATE Convocatoria c SET c.fechaLimiteInscripcion = :ayer WHERE c.id = :id")
                .setParameter("ayer", LocalDateTime.now().minusHours(1)).setParameter("id", id).executeUpdate();
        em.clear();
        // Ana organiza, así que puede sumarse fuera de plazo, pero sin quitarle el sitio a nadie.
        assertThat(voy(ana, id).getEstado()).isEqualTo(EstadoAsistencia.LISTA_ESPERA);
        assertThat(estado(suelto, id)).isEqualTo(EstadoAsistencia.ASISTIRE);
    }

    @Test
    void publicoSinGrupoEntraCualquieraSinPosiciones() {
        entrarComo(suelto);
        Long id = convocatorias.create(partido(TipoInvitacion.ABIERTA, 10).build()).getId();
        assertThat(voy(raul, id).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);
    }

    @Test
    void privadoSinGrupoEntraQuienFueInvitadoOTieneElEnlace() {
        entrarComo(suelto);
        Long id = convocatorias.create(partido(TipoInvitacion.MANUAL, 10).invitadoIds(List.of(raul.getId())).build()).getId();
        String token = invitaciones.crear(id, null).getToken();
        assertThat(voy(raul, id).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);

        entrarComo(rosa);
        assertThatThrownBy(() -> convocatorias.findById(id)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> voy(rosa, id)).isInstanceOf(ForbiddenException.class);
        invitaciones.aceptar(token, null);
        assertThat(estado(rosa, id)).isEqualTo(EstadoAsistencia.ASISTIRE);
        assertThat(convocatorias.findById(id).getPuedeVer()).isTrue();
    }

    @Test
    void unaPersonaDeFueraNoVeLasCuentasNiLasCelebracionesDelGrupo() {
        Long id = convocatorias.create(partido(TipoInvitacion.ABIERTA, 10).grupoId(lunes.getId()).build()).getId();
        em.flush();
        Long cobro = cuentas.crear(lunes.getId(), CobroRequest.builder().tipo(TipoCobro.PARTIDO).convocatoriaId(id)
                .costo(new BigDecimal("40")).cuota(new BigDecimal("4")).build()).getId();
        Long fiesta = cuentas.crear(lunes.getId(), CobroRequest.builder().tipo(TipoCobro.CELEBRACION).motivo(MotivoCelebracion.CUMPLEANOS)
                .homenajeadoId(beto.getId()).fechaEspecial(LocalDate.now().plusDays(3)).convocatoriaId(id)
                .costo(new BigDecimal("20")).cuota(new BigDecimal("2")).build()).getId();

        entrarComo(suelto);
        CuentaPartidoResponse ajena = cuentas.dePartido(id);
        assertThat(ajena.getCobro()).isNull();
        assertThat(ajena.getCuota()).isEqualByComparingTo("4");
        assertThat(ajena.getCelebraciones()).isEmpty();
        assertThatThrownBy(() -> cuentas.verCobro(cobro)).isInstanceOf(RuntimeException.class);

        // Si va, ve lo que le toca pagar de la cancha, pero no la celebración.
        voy(suelto, id);
        ajena = cuentas.dePartido(id);
        assertThat(ajena.getCobro().getYo().getDebe()).isEqualByComparingTo("4");
        assertThat(ajena.getCelebraciones()).isEmpty();
        assertThatThrownBy(() -> cuentas.verCobro(fiesta)).isInstanceOf(RuntimeException.class);

        entrarComo(caro);
        assertThat(cuentas.dePartido(id).getCelebraciones()).hasSize(1);
        assertThat(cuentas.dePartido(id).getCelebraciones().getFirst().getPagan()).isZero();
    }

    // ── El dinero de cada grupo ─────────────────────────────────────────

    private static BigDecimal $(String valor) {
        return new BigDecimal(valor);
    }

    private CobroResponse cobrar(Grupo grupo, Long partidoId, String costo, String cuota) {
        em.flush();
        CobroResponse r = cuentas.crear(grupo.getId(), CobroRequest.builder().tipo(TipoCobro.PARTIDO).convocatoriaId(partidoId)
                .costo(costo == null ? null : $(costo)).cuota(cuota == null ? null : $(cuota)).build());
        em.flush();
        return r;
    }

    private void configurar(Usuario quien, Grupo grupo, boolean activas, boolean caja, String aporte) {
        entrarComo(quien);
        cuentas.configurar(grupo.getId(), new ActivarCuentasRequest(activas, caja, aporte == null ? null : $(aporte)));
        em.flush();
    }

    private Long contraTigres(int porEquipo) {
        entrarComo(ana);
        Long id = entreGrupos(TipoInvitacion.GRUPO, porEquipo, lunes.getId(), tigres.getId());
        entrarComo(raul);
        retos.aceptar(id, tigres.getId());
        entrarComo(ana);
        return id;
    }

    @Test
    void cadaGrupoRecaudaSuMitadASuManera() {
        configurar(raul, tigres, true, false, null);
        Long id = contraTigres(7);
        CobroResponse deLunes = cobrar(lunes, id, "40", "4");
        assertThat(deLunes.getCosto()).isEqualByComparingTo("20");
        assertThat(deLunes.getCostoTotal()).isEqualByComparingTo("40");
        assertThat(deLunes.getPrevistas()).isEqualTo(7);

        // A los Tigres les llega su mitad sin escribir nada: no tienen caja, así que se reparte.
        entrarComo(raul);
        CobroResponse deTigres = cuentas.dePartido(id).getCobro();
        assertThat(deTigres.getGrupoId()).isEqualTo(tigres.getId());
        assertThat(deTigres.getCosto()).isEqualByComparingTo("20");
        assertThat(deTigres.getCuota()).isEqualByComparingTo("2.90");
        assertThat(deTigres.getPuedeCambiarCosto()).isFalse();
        assertThatThrownBy(() -> cuentas.verCobro(deLunes.getId())).isInstanceOf(RuntimeException.class);

        voy(beto, id);
        voy(rosa, id);
        assertThat(cuentas.dePartido(id).getCobro().getYo().getDebe()).isEqualByComparingTo("2.90");
        assertThat(cuentas.pendientes()).extracting(CobroResponse::getGrupoId).containsExactly(tigres.getId());
        entrarComo(ana);
        CobroResponse mio = cuentas.dePartido(id).getCobro();
        assertThat(mio.getPersonas()).extracting(PersonaCobroResponse::getNombre).containsExactly("Beto");
        assertThat(mio.getPorCobrar()).isEqualByComparingTo("4");
        assertThatThrownBy(() -> cuentas.verCobro(deTigres.getId())).isInstanceOf(RuntimeException.class);

        // Lo que sobra va a la caja del que la tiene; la del otro no se entera.
        cuentas.anotarPagos(mio.getId(), List.of(PagosRequest.Pago.builder().usuarioId(beto.getId()).pagado($("25")).build()));
        cuentas.cerrar(mio.getId(), null);
        em.flush();
        assertThat(cuentas.ver(lunes.getId()).getSaldo()).isEqualByComparingTo("5");
        entrarComo(raul);
        assertThat(cuentas.ver(tigres.getId()).getSaldo()).isEqualByComparingTo("0");
        assertThat(cuentas.verCobro(deTigres.getId()).getCerradoEn()).isNull();
    }

    @Test
    void elCostoLoPoneQuienOrganizaYLosCentavosCuadran() {
        configurar(raul, tigres, true, true, "3");
        Long id = contraTigres(7);
        CobroResponse deLunes = cobrar(lunes, id, "40.01", "4");
        assertThat(deLunes.getCosto()).isEqualByComparingTo("20.01");
        entrarComo(raul);
        CobroResponse deTigres = cuentas.dePartido(id).getCobro();
        assertThat(deTigres.getCosto()).isEqualByComparingTo("20.00");
        assertThat(deTigres.getCuota()).isEqualByComparingTo("3");
        // El rival cambia su cuota, no el costo.
        assertThatThrownBy(() -> cuentas.actualizar(deTigres.getId(), CobroRequest.builder().costo($("10")).cuota($("5")).build()))
                .isInstanceOf(ForbiddenException.class);
        assertThat(cuentas.actualizar(deTigres.getId(), CobroRequest.builder().cuota($("5")).build()).getCuota()).isEqualByComparingTo("5");

        entrarComo(ana);
        cuentas.actualizar(deLunes.getId(), CobroRequest.builder().costo($("60")).cuota($("5")).build());
        em.flush();
        entrarComo(raul);
        assertThat(cuentas.verCobro(deTigres.getId()).getCosto()).isEqualByComparingTo("30");
        assertThat(cuentas.verCobro(deTigres.getId()).getCuota()).isEqualByComparingTo("5");
    }

    @Test
    void elRivalQueNoLlevaCuentasEligeComoRecaudarYLeLlegaSuMitad() {
        configurar(raul, tigres, false, true, null);
        Long id = contraTigres(7);
        cobrar(lunes, id, "42", "4");
        entrarComo(raul);
        CuentaPartidoResponse antes = cuentas.dePartido(id);
        assertThat(antes.getCobro()).isNull();
        // La cuota del otro grupo no es la suya.
        assertThat(antes.getCuota()).isNull();
        assertThat(antes.getCostoTotal()).isEqualByComparingTo("42");
        assertThat(antes.getPorConfigurar()).extracting(CuentaPartidoResponse.Opcion::getId).containsExactly(tigres.getId());
        entrarComo(rosa);
        assertThat(cuentas.dePartido(id).getPorConfigurar()).isEmpty();
        assertThat(cuentas.dePartido(id).getCostoTotal()).isNull();

        configurar(raul, tigres, true, false, null);
        assertThat(cuentas.dePartido(id).getCobro().getCuota()).isEqualByComparingTo("3");
    }

    @Test
    void siElRivalPoneElCostoPrimeroElAnfitrionLoPuedeCorregir() {
        Long id = contraTigres(5);
        entrarComo(raul);
        assertThat(cuentas.dePartido(id).getPartes()).isEqualTo(2);
        CobroResponse deTigres = cobrar(tigres, id, "30", "4");
        assertThat(deTigres.getPuedeCambiarCosto()).isTrue();
        entrarComo(ana);
        CuentaPartidoResponse vista = cuentas.dePartido(id);
        assertThat(vista.getCobro()).isNull();
        assertThat(vista.getCostoTotal()).isEqualByComparingTo("30");
        assertThat(vista.getGrupos()).extracting(CuentaPartidoResponse.Opcion::getId).containsExactly(lunes.getId());
        cobrar(lunes, id, "50", "6");
        entrarComo(raul);
        assertThat(cuentas.verCobro(deTigres.getId()).getCosto()).isEqualByComparingTo("25");
        assertThat(cuentas.verCobro(deTigres.getId()).getPuedeCambiarCosto()).isFalse();
    }

    @Test
    void elRivalQueLlegaOSeVaTraeOSueltaSuParte() {
        entrarComo(ana);
        Long id = entreGrupos(TipoInvitacion.GRUPO, 7, lunes.getId(), tigres.getId());
        // Aún sin rival, la otra mitad no la paga quien organiza.
        assertThat(cobrar(lunes, id, "40", "4").getCosto()).isEqualByComparingTo("20");
        entrarComo(raul);
        assertThatThrownBy(() -> cobrar(tigres, id, "40", "4")).isInstanceOf(RuntimeException.class);
        retos.aceptar(id, tigres.getId());
        em.flush();
        Long cobro = cuentas.dePartido(id).getCobro().getId();
        voy(rosa, id);
        entrarComo(raul);
        cuentas.anotarPagos(cobro, List.of(PagosRequest.Pago.builder().usuarioId(rosa.getId()).pagado($("3")).build()));
        em.flush();
        retos.retirar(id, tigres.getId());
        em.flush();
        em.clear();
        // Lo que pagó Rosa sigue anotado en su grupo, ya sin partido.
        assertThat(cuentas.verCobro(cobro).getConvocatoriaId()).isNull();
        assertThat(cuentas.verCobro(cobro).getRecaudado()).isEqualByComparingTo("3");

        // El partido pasa a ser entre todos: los Lunes pagan la cancha entera.
        entrarComo(ana);
        convocatorias.update(id, ConvocatoriaRequest.builder().modoFormacion(ModoFormacion.BALANCEADO)
                .tipoInvitacion(TipoInvitacion.GRUPO).grupoId(lunes.getId()).build());
        em.flush();
        CobroResponse entero = cuentas.dePartido(id).getCobro();
        assertThat(entero.getCosto()).isEqualByComparingTo("40");
        assertThat(entero.getCostoTotal()).isNull();
        // Y vuelve a ser contra otro grupo.
        convocatorias.update(id, ConvocatoriaRequest.builder().modoFormacion(ModoFormacion.EQUIPOS_POR_GRUPO)
                .grupoEquipoIds(List.of(lunes.getId())).build());
        em.flush();
        assertThat(cuentas.dePartido(id).getCobro().getCosto()).isEqualByComparingTo("20");
    }

    @Test
    void elEnlaceDiceLaCuotaDelEquipoDeQuienInvita() {
        configurar(raul, tigres, true, false, null);
        Long id = contraTigres(7);
        cobrar(lunes, id, "40", "4");
        String deAna = invitaciones.crear(id, null).getToken();
        entrarComo(suelto);
        assertThat(invitaciones.ver(deAna).getCuota()).isEqualByComparingTo("4");
        entrarComo(rosa);
        assertThat(invitaciones.ver(deAna).getCuota()).isEqualByComparingTo("2.90");
    }

    // ── Partidos que se repiten ─────────────────────────────────────────

    private ConfiguracionRecurrente regla(TipoInvitacion tipo, ModoFormacion modo) {
        return ConfiguracionRecurrente.builder().titulo("Fijo").deporte(futbol).creadoPor(ana).cupoMaximo(7)
                .rruleExpression("FREQ=DAILY").horariosPorDia(Map.of("DEFAULT", new HorarioDia("00:00", "23:59", 60, 1)))
                .tipoInvitacion(tipo).modoFormacion(modo).activo(true).publicarAutomaticamente(true).build();
    }

    private List<Convocatoria> generar(ConfiguracionRecurrente regla) {
        em.persist(regla);
        em.flush();
        generador.generarInstanciasProximas();
        generador.abrirBorradoresProgramados();
        em.flush();
        return em.createQuery("SELECT c FROM Convocatoria c WHERE c.configuracionRecurrente = :r ORDER BY c.fechaHora", Convocatoria.class)
                .setParameter("r", regla).getResultList();
    }

    @Test
    void unRetoFijoSePideLaPrimeraVezYLuegoSeRepite() {
        ConfiguracionRecurrente regla = regla(TipoInvitacion.GRUPO, ModoFormacion.EQUIPOS_POR_GRUPO);
        regla.setGrupoEquipoIds(List.of(lunes.getId(), tigres.getId()));
        List<Convocatoria> partidos = generar(regla);
        Long id = partidos.getLast().getId();
        assertThat(estado(beto, id)).isEqualTo(EstadoAsistencia.PENDIENTE);
        assertThat(estado(rosa, id)).isNull();
        entrarComo(raul);
        assertThat(retos.pendientes()).extracting(RetoResponse.Pendiente::convocatoriaId).contains(id);
        retos.aceptar(id, tigres.getId());
        em.flush();

        // Al generar otro partido de la misma regla, el rival ya no tiene que contestar.
        em.createQuery("UPDATE Convocatoria c SET c.fechaHora = :f, c.fechaAperturaInscripcion = :f WHERE c.id <> :id AND c.configuracionRecurrente.id = :r")
                .setParameter("f", LocalDateTime.now().minusDays(20)).setParameter("id", id).setParameter("r", regla.getId()).executeUpdate();
        em.createQuery("UPDATE Convocatoria c SET c.fechaHora = :f, c.fechaAperturaInscripcion = :f WHERE c.id = :id")
                .setParameter("f", LocalDateTime.now().minusDays(10)).setParameter("id", id).executeUpdate();
        em.clear();
        generador.generarInstanciasProximas();
        em.flush();
        List<Long> nuevos = em.createQuery("SELECT c.id FROM Convocatoria c WHERE c.configuracionRecurrente.id = :r AND c.fechaHora > :hoy", Long.class)
                .setParameter("r", regla.getId()).setParameter("hoy", LocalDateTime.now().minusDays(1)).getResultList();
        assertThat(nuevos).isNotEmpty();
        assertThat(nuevos).allSatisfy(n -> assertThat(estado(rosa, n)).isEqualTo(EstadoAsistencia.PENDIENTE));
    }

    @Test
    void unaReglaPrivadaSinGrupoInvitaASuGente() {
        ConfiguracionRecurrente regla = regla(TipoInvitacion.MANUAL, ModoFormacion.BALANCEADO);
        regla.setInvitadoIds(List.of(raul.getId()));
        Long id = generar(regla).getLast().getId();
        assertThat(estado(ana, id)).isEqualTo(EstadoAsistencia.PENDIENTE);
        assertThat(estado(raul, id)).isEqualTo(EstadoAsistencia.PENDIENTE);
        assertThat(estado(rosa, id)).isNull();
    }

    @Test
    void unaReglaPublicaDeUnGrupoSigueSiendoPublica() {
        ConfiguracionRecurrente regla = regla(TipoInvitacion.ABIERTA, ModoFormacion.BALANCEADO);
        regla.setGrupoDestino(lunes);
        Convocatoria c = generar(regla).getLast();
        assertThat(c.getTipoInvitacion()).isEqualTo(TipoInvitacion.ABIERTA);
        assertThat(c.getGrupo().getId()).isEqualTo(lunes.getId());
        assertThat(estado(beto, c.getId())).isEqualTo(EstadoAsistencia.PENDIENTE);
        assertThat(voy(suelto, c.getId()).getEstado()).isEqualTo(EstadoAsistencia.ASISTIRE);
    }
}
