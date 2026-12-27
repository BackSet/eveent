package com.event.backend.service;

import com.event.backend.dto.cuenta.ActivarCuentasRequest;
import com.event.backend.dto.cuenta.CobroRequest;
import com.event.backend.dto.cuenta.CobroResponse;
import com.event.backend.dto.cuenta.CuentasResponse;
import com.event.backend.dto.cuenta.MovimientoRequest;
import com.event.backend.dto.cuenta.PagosRequest.Pago;
import com.event.backend.dto.cuenta.PersonaCobroResponse;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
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
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Contra la base de datos real: el saldo sale de consultas que suman. Cada prueba se deshace al terminar. */
@SpringBootTest
@Transactional
class CuentaServiceTest {

    @Autowired CuentaService service;
    @Autowired CajaService cajaService;
    @Autowired GrupoService grupoService;
    @Autowired ConvocatoriaService convocatoriaService;
    @Autowired EntityManager em;

    private Usuario lucia;
    private Usuario marco;
    private Usuario ivan;
    private Grupo grupo;
    private Convocatoria partido;

    @BeforeEach
    void setUp() {
        lucia = usuario("Lucía");
        marco = usuario("Marco");
        ivan = usuario("Iván");
        grupo = Grupo.builder().nombre("Los del jueves").creadoPor(lucia).cuentasActivas(true)
                .miembros(new ArrayList<>(List.of(lucia, marco, ivan))).build();
        em.persist(grupo);
        partido = Convocatoria.builder().titulo("Fútbol del jueves").fechaHora(LocalDateTime.now().plusDays(2))
                .creadoPor(lucia).estado(EstadoConvocatoria.ABIERTA).tipoInvitacion(TipoInvitacion.GRUPO).grupo(grupo).build();
        em.persist(partido);
        entrarComo(lucia);
    }

    @AfterEach
    void salir() {
        SecurityContextHolder.clearContext();
    }

    private Usuario usuario(String nombre) {
        Usuario u = Usuario.builder().nombre(nombre).email(nombre + System.nanoTime() + "@prueba.test").build();
        em.persist(u);
        return u;
    }

    private void entrarComo(Usuario u) {
        em.flush();
        UserDetailsImpl detalles = new UserDetailsImpl(u, List.of(), List.of("ver_grupos", "ver_convocatorias"));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(detalles, null, detalles.getAuthorities()));
    }

    private Asistencia va(Usuario u, String externo) {
        Asistencia a = Asistencia.builder().convocatoria(partido).usuario(u).nombreExterno(externo).estado(EstadoAsistencia.ASISTIRE).build();
        em.persist(a);
        return a;
    }

    private static BigDecimal $(String valor) {
        return new BigDecimal(valor);
    }

    private CobroResponse cobrarPartido(String costo, String cuota) {
        em.flush();
        return service.crear(grupo.getId(), CobroRequest.builder().tipo(TipoCobro.PARTIDO).convocatoriaId(partido.getId())
                .costo($(costo)).cuota($(cuota)).build());
    }

    private CobroRequest.CobroRequestBuilder cena(String costo, String cuota, String caja) {
        return CobroRequest.builder().tipo(TipoCobro.EVENTO).nombre("Cena navideña").costo($(costo)).cuota($(cuota)).aporteCaja($(caja))
                .usuarioIds(List.of(lucia.getId(), marco.getId(), ivan.getId()));
    }

    private void ingresar(String monto) {
        service.anotarMovimiento(grupo.getId(), new MovimientoRequest(TipoMovimientoCaja.INGRESO, $(monto), "Rifa", null));
    }

    private static Pago paga(Usuario u, String monto) {
        return Pago.builder().usuarioId(u.getId()).pagado($(monto)).build();
    }

    private static PersonaCobroResponse persona(CobroResponse c, String nombre) {
        return c.getPersonas().stream().filter(p -> p.getNombre().equals(nombre)).findFirst().orElseThrow();
    }

    @Test
    void loQueSobraDeLaCanchaPasaALaCajaAlCerrar() {
        va(lucia, null);
        va(marco, null);
        Asistencia primo = va(null, "Primo de Iván");
        CobroResponse cobro = cobrarPartido("10", "5");
        assertThat(cobro.getPorCobrar()).isEqualByComparingTo("15");

        cobro = service.anotarPagos(cobro.getId(), List.of(paga(lucia, "5"), paga(marco, "5"),
                Pago.builder().asistenciaId(primo.getId()).pagado($("5")).build()));

        assertThat(cobro.getRecaudado()).isEqualByComparingTo("15");
        assertThat(cobro.getAlDia()).isEqualTo(3);
        assertThat(cobro.getPorCobrar()).isEqualByComparingTo("0");
        // Hasta cerrar, ese dinero todavía no es de la caja.
        assertThat(service.ver(grupo.getId()).getSaldo()).isEqualByComparingTo("0");

        service.cerrar(cobro.getId(), null);

        CuentasResponse cuentas = service.ver(grupo.getId());
        assertThat(cuentas.getSaldo()).isEqualByComparingTo("5");
        assertThat(cuentas.getMovimientos()).singleElement()
                .satisfies(m -> assertThat(m.getMonto()).isEqualByComparingTo("5"));

        service.reabrir(cobro.getId());
        assertThat(service.ver(grupo.getId()).getSaldo()).isEqualByComparingTo("0");
    }

    @Test
    void quienPagaTardeSumaALaCajaYElCostoFinalPuedeCambiar() {
        va(lucia, null);
        va(marco, null);
        Long id = cobrarPartido("10", "6").getId();
        service.anotarPagos(id, List.of(paga(lucia, "6")));

        service.cerrar(id, $("8"));
        assertThat(cajaService.saldo(grupo.getId())).isEqualByComparingTo("-2");
        assertThat(service.verCobro(id).getPorCobrar()).isEqualByComparingTo("6");

        service.anotarPagos(id, List.of(paga(marco, "6")));
        assertThat(cajaService.saldo(grupo.getId())).isEqualByComparingTo("4");
    }

    @Test
    void enUnPartidoPagaQuienVa() {
        va(lucia, null);
        Asistencia deMarco = va(marco, null);
        va(ivan, null);
        Long id = cobrarPartido("12", "4").getId();
        service.anotarPagos(id, List.of(paga(marco, "4"), Pago.builder().usuarioId(ivan.getId()).exento(true).build()));

        // Marco se baja después de pagar: su dinero sigue contando, pero ya no participa.
        deMarco.setEstado(EstadoAsistencia.NO_ASISTIRE);
        em.flush();
        CobroResponse cobro = service.verCobro(id);

        assertThat(cobro.getPagan()).isEqualTo(1);
        assertThat(cobro.getRecaudado()).isEqualByComparingTo("4");
        assertThat(cobro.getPorCobrar()).isEqualByComparingTo("4");
        assertThat(persona(cobro, "Marco").getParticipa()).isFalse();
        assertThat(persona(cobro, "Iván").getDebe()).isEqualByComparingTo("0");

        partido.setEstado(EstadoConvocatoria.CANCELADA);
        em.flush();
        assertThat(service.verCobro(id).getPorCobrar()).isEqualByComparingTo("0");
    }

    @Test
    void unEventoUsaLaCajaYLaGenteCompleta() {
        ingresar("50");
        CobroResponse cobro = service.crear(grupo.getId(), cena("65", "5", "50").build());

        // Lo reservado para un evento no se puede prometer a otro.
        assertThat(service.ver(grupo.getId()).getReservado()).isEqualByComparingTo("50");
        assertThatThrownBy(() -> service.crear(grupo.getId(), cena("20", "0", "10").build())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.actualizar(cobro.getId(), cena("65", "5", "51").build())).isInstanceOf(BusinessException.class);
        service.actualizar(cobro.getId(), cena("65", "5", "50").build());

        service.anotarPagos(cobro.getId(), List.of(paga(lucia, "5"), paga(marco, "5"), paga(ivan, "5")));
        service.cerrar(cobro.getId(), null);

        CuentasResponse cuentas = service.ver(grupo.getId());
        assertThat(cuentas.getSaldo()).isEqualByComparingTo("0");
        assertThat(cuentas.getReservado()).isEqualByComparingTo("0");
    }

    @Test
    void loRecaudadoEnUnFondoEntraEnLaCajaAlMomento() {
        Long id = service.crear(grupo.getId(), CobroRequest.builder().tipo(TipoCobro.FONDO).nombre("Para uniformes").cuota($("10"))
                .usuarioIds(List.of(marco.getId(), ivan.getId())).build()).getId();
        service.anotarPagos(id, List.of(paga(marco, "12.50")));

        assertThat(cajaService.saldo(grupo.getId())).isEqualByComparingTo("12.50");
        CobroResponse cerrado = service.cerrar(id, null);
        assertThat(cajaService.saldo(grupo.getId())).isEqualByComparingTo("12.50");
        assertThat(cerrado.getPorCobrar()).isEqualByComparingTo("0");
    }

    @Test
    void noSeQuitaDeUnEventoAQuienYaPago() {
        Long id = service.crear(grupo.getId(), cena("30", "10", "0")
                .invitados(List.of(new CobroRequest.Invitado(null, "Novia de Marco"))).build()).getId();
        service.anotarPagos(id, List.of(paga(marco, "10")));

        assertThatThrownBy(() -> service.actualizar(id, cena("30", "10", "0").usuarioIds(List.of(lucia.getId())).build()))
                .isInstanceOf(BusinessException.class).hasMessageContaining("Marco");
        assertThatThrownBy(() -> service.eliminar(id)).isInstanceOf(BusinessException.class);

        CobroResponse sinIvan = service.actualizar(id, cena("30", "10", "0").usuarioIds(List.of(lucia.getId(), marco.getId())).build());
        assertThat(sinIvan.getPersonas()).extracting(PersonaCobroResponse::getNombre)
                .containsExactlyInAnyOrder("Lucía", "Marco", "Novia de Marco");
        assertThatThrownBy(() -> service.actualizar(id, cena("30", "10", "0").usuarioIds(List.of(marco.getId(), usuario("Ajeno").getId())).build()))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void unJugadorVeLoSuyoPeroNoQuienDebeNiPuedeCambiarNada() {
        va(marco, null);
        va(ivan, null);
        Long id = cobrarPartido("10", "5").getId();
        entrarComo(marco);

        CobroResponse cobro = service.verCobro(id);
        assertThat(cobro.getPersonas()).isNull();
        assertThat(cobro.getYo().getDebe()).isEqualByComparingTo("5");
        assertThat(service.pendientes()).extracting(CobroResponse::getId).containsExactly(id);

        assertThatThrownBy(() -> service.anotarPagos(id, List.of(paga(marco, "5")))).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.cerrar(id, null)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.configurar(grupo.getId(), new ActivarCuentasRequest(false, null, null))).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> ingresar("5")).isInstanceOf(ForbiddenException.class);

        entrarComo(usuario("Ajeno"));
        assertThatThrownBy(() -> service.ver(grupo.getId())).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.verCobro(id)).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void dejarDeLlevarCuentasLasOcultaSinPerderlas() {
        va(marco, null);
        Long id = cobrarPartido("10", "5").getId();
        ingresar("20");

        assertThat(service.configurar(grupo.getId(), new ActivarCuentasRequest(false, null, null)).getSaldo()).isNull();
        assertThatThrownBy(() -> service.verCobro(id)).isInstanceOf(NotFoundException.class);
        assertThat(service.dePartido(partido.getId()).getCobro()).isNull();
        entrarComo(marco);
        assertThat(service.pendientes()).isEmpty();
        entrarComo(lucia);

        assertThat(service.configurar(grupo.getId(), new ActivarCuentasRequest(true, null, null)).getSaldo()).isEqualByComparingTo("20");
    }

    @Test
    void elPartidoSeOfreceUnaVezYRecuerdaElUltimoCosto() {
        assertThat(service.dePartido(partido.getId()).getGrupos()).singleElement()
                .satisfies(g -> assertThat(g.getUltimoCosto()).isNull());
        cobrarPartido("40", "4");
        assertThat(service.dePartido(partido.getId()).getCobro().getCuota()).isEqualByComparingTo("4");
        assertThatThrownBy(() -> cobrarPartido("40", "4")).isInstanceOf(BusinessException.class);

        partido = Convocatoria.builder().titulo("Otro").fechaHora(LocalDateTime.now().plusDays(9)).creadoPor(lucia)
                .estado(EstadoConvocatoria.ABIERTA).build();
        em.persist(partido);
        assertThat(service.dePartido(partido.getId()).getGrupos()).singleElement()
                .satisfies(g -> assertThat(g.getUltimoCosto()).isEqualByComparingTo("40"));
    }

    @Test
    void elCostoSeReparteEntreLasPlazasDelPartido() {
        va(lucia, null);
        va(marco, null);
        partido.setCupoMaximo(0);
        em.flush();
        assertThat(service.dePartido(partido.getId()).getPrevistas()).isEqualTo(2);

        partido.setCupoMaximo(10);
        assertThat(service.dePartido(partido.getId()).getPrevistas()).isEqualTo(10);
        assertThat(cobrarPartido("30", "4").getPrevistas()).isEqualTo(10);

        partido.setModoFormacion(ModoFormacion.EQUIPOS_POR_GRUPO);
        Grupo rival = Grupo.builder().nombre("Rivales").creadoPor(lucia).build();
        em.persist(rival);
        for (Grupo g : List.of(grupo, rival)) {
            BandoConvocatoria equipo = BandoConvocatoria.builder().convocatoria(partido).nombre(g.getNombre()).build();
            em.persist(equipo);
            em.persist(ConvocatoriaGrupoEquipo.builder().convocatoria(partido).grupo(g).equipo(equipo).nombreEquipo(g.getNombre()).build());
        }
        em.flush();
        assertThat(service.dePartido(partido.getId()).getCobro().getPrevistas()).isEqualTo(10);
    }

    @Test
    void sinCajaElCostoSeReparteEntreQuienesJuegan() {
        service.configurar(grupo.getId(), new ActivarCuentasRequest(true, false, null));
        partido.setCupoMaximo(7);
        va(lucia, null);
        va(marco, null);
        CobroResponse cobro = cobrarPartido("20", "9");
        // 20 entre 7 plazas, redondeado para que alcance. La cuota que se envíe no cuenta.
        assertThat(cobro.getCuota()).isEqualByComparingTo("2.90");
        assertThat(cobro.getSeReparte()).isTrue();
        assertThat(service.anotarPagos(cobro.getId(), List.of(paga(marco, "2.90"))).getPorCobrar()).isEqualByComparingTo("2.90");

        // Ya se jugó y solo fueron dos.
        partido.setFechaHora(LocalDateTime.now().minusHours(2));
        em.flush();
        assertThat(service.verCobro(cobro.getId()).getCuota()).isEqualByComparingTo("10");
        cobro = service.anotarPagos(cobro.getId(), List.of(Pago.builder().usuarioId(lucia.getId()).exento(true).build()));
        assertThat(persona(cobro, "Marco").getDebe()).isEqualByComparingTo("17.10");

        cobro = service.cerrar(cobro.getId(), $("30"));
        assertThat(cobro.getCuota()).isEqualByComparingTo("30");
        va(ivan, null);
        em.flush();
        assertThat(service.verCobro(cobro.getId()).getCuota()).isEqualByComparingTo("30");
        // Lo que falta o sobra no toca ninguna caja.
        assertThat(service.ver(grupo.getId()).getSaldo()).isEqualByComparingTo("0");
        assertThat(service.ver(grupo.getId()).getMovimientos()).isEmpty();
        assertThatThrownBy(() -> service.crear(grupo.getId(), CobroRequest.builder().tipo(TipoCobro.FONDO).nombre("Balones").build()))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.crear(grupo.getId(), cena("30", "5", "10").build())).isInstanceOf(BusinessException.class);
    }

    @Test
    void cambiarComoRecaudaSoloTocaLosPartidosPorJugar() {
        partido.setCupoMaximo(10);
        Long id = cobrarPartido("40", "5").getId();
        service.configurar(grupo.getId(), new ActivarCuentasRequest(true, false, null));
        assertThat(service.verCobro(id).getCuota()).isEqualByComparingTo("4");
        service.configurar(grupo.getId(), new ActivarCuentasRequest(true, true, $("6")));
        assertThat(service.verCobro(id).getCuota()).isEqualByComparingTo("6");

        partido.setFechaHora(LocalDateTime.now().minusHours(2));
        em.flush();
        service.configurar(grupo.getId(), new ActivarCuentasRequest(true, false, null));
        assertThat(service.verCobro(id).getCuota()).isEqualByComparingTo("6");
        assertThat(service.verCobro(id).getCajaChica()).isTrue();
    }

    @Test
    void eliminarElPartidoConservaLosPagosYElGrupoConDineroNoSeElimina() {
        Asistencia primo = va(null, "Primo de Iván");
        Long id = cobrarPartido("10", "5").getId();
        service.anotarPagos(id, List.of(Pago.builder().asistenciaId(primo.getId()).pagado($("5")).build()));
        em.flush();
        em.clear();

        convocatoriaService.delete(partido.getId());
        em.flush();
        em.clear();

        CobroResponse cobro = service.verCobro(id);
        assertThat(cobro.getConvocatoriaId()).isNull();
        assertThat(cobro.getNombre()).isEqualTo("Fútbol del jueves");
        assertThat(persona(cobro, "Primo de Iván").getPagado()).isEqualByComparingTo("5");
        assertThatThrownBy(() -> grupoService.delete(grupo.getId())).isInstanceOf(BusinessException.class);
    }

    @Test
    void eliminarUnPartidoSinPagosEliminaSuCobro() {
        Long id = cobrarPartido("10", "5").getId();
        em.flush();
        em.clear();

        convocatoriaService.delete(partido.getId());
        em.flush();
        em.clear();

        assertThat(em.find(Cobro.class, id)).isNull();
        grupoService.delete(grupo.getId());
        em.flush();
    }
}
