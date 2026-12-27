package com.event.backend.service;

import com.event.backend.dto.cuenta.CobroRequest;
import com.event.backend.dto.cuenta.CobroResponse;
import com.event.backend.dto.cuenta.CuentasResponse;
import com.event.backend.dto.cuenta.PagosRequest.Pago;
import com.event.backend.dto.cuenta.PersonaCobroResponse;
import com.event.backend.dto.celebracion.FechasEspecialesResponse.Fecha;
import com.event.backend.dto.usuario.UsuarioProfileRequest;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.exception.NotFoundException;
import com.event.backend.dto.grupo.GrupoMiembroResponse;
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
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Lo importante: quien cumple años no se entera de nada, ni siquiera si organiza el grupo. */
@SpringBootTest
@Transactional
class FechasEspecialesServiceTest {

    @Autowired FechasEspecialesService service;
    @Autowired CuentaService cuentas;
    @Autowired CajaService caja;
    @Autowired CobroPartidoService cobroPartido;
    @Autowired ConvocatoriaService convocatorias;
    @Autowired GrupoService grupos;
    @Autowired UsuarioService usuarios;
    @Autowired EntityManager em;

    private final LocalDate dia = LocalDate.now().plusDays(5);
    private Usuario lucia;
    private Usuario marco;
    private Usuario ana;
    private Grupo grupo;
    private Convocatoria partido;

    @BeforeEach
    void setUp() {
        lucia = usuario("Lucía");
        marco = usuario("Marco");
        ana = usuario("Ana");
        ana.setCumpleanos(dia.format(DateTimeFormatter.ofPattern("MM-dd")));
        grupo = Grupo.builder().nombre("Los del jueves").creadoPor(lucia).cuentasActivas(true)
                .miembros(new ArrayList<>(List.of(lucia, marco, ana))).build();
        em.persist(grupo);
        partido = Convocatoria.builder().titulo("Fútbol del jueves").fechaHora(dia.plusDays(1).atTime(20, 0)).cupoMaximo(10)
                .creadoPor(lucia).estado(EstadoConvocatoria.ABIERTA).tipoInvitacion(TipoInvitacion.GRUPO).grupo(grupo).build();
        em.persist(partido);
        for (Usuario u : List.of(lucia, marco, ana)) {
            em.persist(Asistencia.builder().convocatoria(partido).usuario(u).estado(EstadoAsistencia.ASISTIRE).build());
        }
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

    private void entrarComo(Usuario u, String... autoridades) {
        em.flush();
        List<String> permisos = new ArrayList<>(List.of("ver_grupos", "ver_convocatorias"));
        permisos.addAll(List.of(autoridades));
        UserDetailsImpl detalles = new UserDetailsImpl(u, List.of(), permisos);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(detalles, null, detalles.getAuthorities()));
    }

    private static BigDecimal $(String valor) {
        return new BigDecimal(valor);
    }

    private CobroRequest.CobroRequestBuilder pastel(Usuario para) {
        return CobroRequest.builder().tipo(TipoCobro.CELEBRACION).motivo(MotivoCelebracion.CUMPLEANOS).homenajeadoId(para.getId()).fechaEspecial(dia).costo($("18")).cuota($("2"));
    }

    private List<Fecha> fechas() {
        return service.proximas(null).getFechas();
    }

    private Long pastelEnElPartido() {
        return cuentas.crear(grupo.getId(), pastel(ana).convocatoriaId(partido.getId()).build()).getId();
    }

    @Test
    void avisaATodosMenosAQuienCumpleAnos() {
        assertThat(fechas()).singleElement().satisfies(c -> {
            assertThat(c.getHomenajeadoNombre()).isEqualTo("Ana");
            assertThat(c.getFecha()).isEqualTo(dia);
            assertThat(c.getCelebracion()).isNull();
            assertThat(c.getGrupos()).hasSize(1);
        });
        assertThat(service.sinCelebrarEn(partido.getId())).hasSize(1);
        assertThat(service.partidoCercano(grupo.getId(), dia, ana.getId(), null)).hasValueSatisfying(p -> {
            assertThat(p.getId()).isEqualTo(partido.getId());
            assertThat(p.getPersonas()).isEqualTo(9);
        });
        assertThat(service.partidoCercano(grupo.getId(), dia.plusDays(20), ana.getId(), null)).isEmpty();

        entrarComo(marco);
        assertThat(fechas()).singleElement().satisfies(c -> assertThat(c.getGrupos()).isEmpty());

        entrarComo(ana);
        assertThat(fechas()).isEmpty();
        assertThat(service.sinCelebrarEn(partido.getId())).isEmpty();

        entrarComo(usuario("Otra persona"));
        assertThat(fechas()).isEmpty();
    }

    @Test
    void elPastelLoPaganLosDemasAdemasDeLaCancha() {
        cuentas.crear(grupo.getId(), CobroRequest.builder().tipo(TipoCobro.PARTIDO).convocatoriaId(partido.getId())
                .costo($("30")).cuota($("3")).build());
        Long id = pastelEnElPartido();

        CobroResponse pastel = cuentas.verCobro(id);
        assertThat(pastel.getNombre()).isEqualTo("Cumpleaños de Ana");
        assertThat(pastel.getPersonas()).extracting(PersonaCobroResponse::getNombre).containsExactly("Lucía", "Marco");
        assertThat(pastel.getPrevistas()).isEqualTo(9);
        assertThat(fechas()).singleElement().satisfies(c -> {
            assertThat(c.getCelebracion().getId()).isEqualTo(id);
            assertThat(c.getCelebracion().getFecha()).isEqualTo(dia.plusDays(1));
            assertThat(c.getGrupos()).isEmpty();
        });
        assertThatThrownBy(this::pastelEnElPartido).isInstanceOf(BusinessException.class);

        entrarComo(marco);
        assertThat(cuentas.pendientes()).extracting(c -> c.getYo().getDebe().intValue()).containsExactlyInAnyOrder(3, 2);
        assertThat(cuentas.dePartido(partido.getId()).getCelebraciones()).hasSize(1);
        assertThat(cuentas.verCobro(id).getPersonas()).isNull();
        assertThatThrownBy(() -> cuentas.eliminar(id)).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void quienCumpleAnosNoVeNadaAunqueTengaTodosLosPermisos() {
        cuentas.crear(grupo.getId(), CobroRequest.builder().tipo(TipoCobro.PARTIDO).convocatoriaId(partido.getId())
                .costo($("30")).cuota($("3")).build());
        Long id = pastelEnElPartido();
        cuentas.anotarPagos(id, List.of(Pago.builder().usuarioId(marco.getId()).pagado($("2")).build()));
        CuentasResponse deLucia = cuentas.ver(grupo.getId());
        assertThat(deLucia.getCobros()).hasSize(2);

        entrarComo(ana, "ROLE_SUPERADMIN", "editar_grupos", "editar_convocatorias");
        assertThat(cuentas.pendientes()).extracting(CobroResponse::getTipo).containsExactly(TipoCobro.PARTIDO);
        assertThat(cuentas.dePartido(partido.getId()).getCelebraciones()).isEmpty();
        assertThat(cuentas.dePartido(partido.getId()).getCobro().getCuota()).isEqualByComparingTo("3");
        CuentasResponse suyas = cuentas.ver(grupo.getId());
        assertThat(suyas.getCobros()).extracting(CobroResponse::getTipo).containsExactly(TipoCobro.PARTIDO);
        assertThat(suyas.getPorCobrar()).isEqualByComparingTo("9");
        // Igual que una cuenta que no existe, se intente lo que se intente.
        String noExiste = "Esa cuenta ya no existe.";
        assertThatThrownBy(() -> cuentas.verCobro(id)).isInstanceOf(NotFoundException.class).hasMessage(noExiste);
        assertThatThrownBy(() -> cuentas.cerrar(id, null)).hasMessage(noExiste);
        assertThatThrownBy(() -> cuentas.reabrir(id)).hasMessage(noExiste);
        assertThatThrownBy(() -> cuentas.eliminar(id)).hasMessage(noExiste);
        assertThatThrownBy(() -> cuentas.actualizar(id, new CobroRequest())).hasMessage(noExiste);
        assertThatThrownBy(() -> cuentas.anotarPagos(id, List.of())).hasMessage(noExiste);
        assertThatThrownBy(() -> cuentas.crear(grupo.getId(), pastel(ana).fecha(dia).build())).isInstanceOf(BusinessException.class);
        assertThat(usuarios.findById(lucia.getId()).getCumpleanos()).isNull();
    }

    @Test
    void elCumpleanosSeCelebraOtroDiaYSoloSeAvisaUnaVez() {
        cuentas.crear(grupo.getId(), pastel(ana).fecha(dia.plusDays(3)).concepto(" Pizza y regalo ").usuarioIds(List.of(marco.getId())).build());

        assertThat(fechas()).singleElement().satisfies(f -> {
            assertThat(f.getFecha()).isEqualTo(dia);
            assertThat(f.getCelebracion().getFecha()).isEqualTo(dia.plusDays(3));
        });
        assertThat(service.sinCelebrarEn(partido.getId())).isEmpty();
        assertThat(cuentas.pendientes()).isEmpty();
        entrarComo(marco);
        assertThat(cuentas.pendientes()).singleElement().satisfies(c -> assertThat(c.getConcepto()).isEqualTo("Pizza y regalo"));
        entrarComo(ana);
        assertThat(fechas()).isEmpty();
    }

    private CobroRequest.CobroRequestBuilder boda(Usuario de) {
        return CobroRequest.builder().tipo(TipoCobro.CELEBRACION).motivo(MotivoCelebracion.CASAMIENTO)
                .homenajeadoId(de.getId()).fechaEspecial(dia.plusDays(40));
    }

    @Test
    void otrasFechasSonSorpresaSoloSiSePide() {
        ana.setCumpleanos(null);
        CobroResponse boda = cuentas.crear(grupo.getId(), boda(ana).build());
        assertThat(boda.getNombre()).isEqualTo("Casamiento de Ana");
        assertThat(boda.getFecha()).isEqualTo(dia.plusDays(40));
        assertThat(boda.getCosto()).isEqualByComparingTo("0");

        entrarComo(ana);
        assertThat(fechas()).singleElement().satisfies(f -> assertThat(f.getMotivo()).isEqualTo(MotivoCelebracion.CASAMIENTO));
        assertThat(cuentas.verCobro(boda.getId()).getYo()).isNull();

        entrarComo(lucia);
        cuentas.actualizar(boda.getId(), CobroRequest.builder().sorpresa(true).costo($("20")).cuota($("10"))
                .usuarioIds(List.of(lucia.getId(), marco.getId(), ana.getId())).build());
        assertThat(cuentas.verCobro(boda.getId()).getPersonas()).hasSize(2);
        entrarComo(ana);
        assertThat(fechas()).isEmpty();
        assertThatThrownBy(() -> cuentas.verCobro(boda.getId())).isInstanceOf(NotFoundException.class);
    }

    @Test
    void sePuedeCelebrarLoPropioYLoQueNoEsDeNadie() {
        assertThat(cuentas.crear(grupo.getId(), boda(lucia).build()).getSorpresa()).isFalse();
        assertThatThrownBy(() -> cuentas.crear(grupo.getId(), boda(lucia).sorpresa(true).build())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> cuentas.crear(grupo.getId(), pastel(lucia).build())).isInstanceOf(BusinessException.class);

        CobroRequest.CobroRequestBuilder otra = CobroRequest.builder().tipo(TipoCobro.CELEBRACION).motivo(MotivoCelebracion.OTRO)
                .fechaEspecial(dia).convocatoriaId(partido.getId()).costo($("10")).cuota($("1"));
        assertThatThrownBy(() -> cuentas.crear(grupo.getId(), otra.build())).isInstanceOf(BusinessException.class);
        CobroResponse aniversario = cuentas.crear(grupo.getId(), otra.nombre("Aniversario del grupo").build());
        assertThat(aniversario.getPersonas()).hasSize(3);
        assertThat(aniversario.getPrevistas()).isEqualTo(10);

        entrarComo(marco);
        assertThatThrownBy(() -> cuentas.crear(grupo.getId(), boda(ana).build())).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void laCajaEsLaMismaParaTodosAunqueSobreDelPastel() {
        Long id = pastelEnElPartido();
        cuentas.anotarPagos(id, List.of(Pago.builder().usuarioId(marco.getId()).pagado($("25")).build()));
        cuentas.cerrar(id, null);

        assertThat(caja.saldo(grupo.getId())).isEqualByComparingTo("0");
        assertThat(cuentas.ver(grupo.getId()).getMovimientos()).isEmpty();
        assertThat(cobroPartido.cuotaDePartido(partido, grupo.getId())).isNull();
    }

    @Test
    void sinPartidoYSinCuentasTambienSePuede() {
        grupo.setCuentasActivas(false);
        CobroResponse festejo = cuentas.crear(grupo.getId(), pastel(ana).fecha(dia)
                .usuarioIds(List.of(lucia.getId(), marco.getId(), ana.getId())).build());

        assertThat(festejo.getPersonas()).extracting(PersonaCobroResponse::getNombre).containsExactly("Lucía", "Marco");
        entrarComo(marco);
        assertThat(cuentas.pendientes()).hasSize(1);
        entrarComo(ana);
        assertThat(cuentas.pendientes()).isEmpty();
    }

    @Test
    void siCumpleAnosQuienOrganizaLoPuedeOrganizarElGrupo() {
        lucia.setCumpleanos(ana.getCumpleanos());
        entrarComo(marco);
        assertThatThrownBy(this::pastelEnElPartido).isInstanceOf(ForbiddenException.class);
        CobroResponse festejo = cuentas.crear(grupo.getId(), pastel(lucia).convocatoriaId(partido.getId()).build());
        assertThat(festejo.getPuedeGestionar()).isTrue();
        cuentas.anotarPagos(festejo.getId(), List.of(Pago.builder().usuarioId(ana.getId()).pagado($("2")).build()));

        entrarComo(ana);
        assertThat(cuentas.verCobro(festejo.getId()).getPuedeGestionar()).isFalse();

        entrarComo(lucia);
        assertThat(cuentas.ver(grupo.getId()).getCobros()).isEmpty();
        assertThat(fechas()).extracting(Fecha::getHomenajeadoNombre).containsExactly("Ana");
        // Ni al borrar el partido o el grupo se le dice que hay dinero.
        em.clear();
        convocatorias.delete(partido.getId());
        grupos.delete(grupo.getId());
    }

    @Test
    void conOtroOrganizadorElFestejoLoLlevaEsaPersona() {
        em.flush();
        em.clear();
        grupos.assignOrganizador(grupo.getId(), marco.getId());
        entrarComo(ana);
        assertThatThrownBy(() -> cuentas.crear(grupo.getId(), pastel(lucia).fecha(dia).build())).isInstanceOf(ForbiddenException.class);
        entrarComo(marco);
        assertThat(cuentas.crear(grupo.getId(), pastel(lucia).fecha(dia).usuarioIds(List.of(marco.getId())).build()).getPuedeGestionar()).isTrue();
    }

    @Test
    void losCumpleanosDeLosJugadoresSoloLosVeLaGenteDelGrupo() {
        assertThat(grupos.findJugadores(grupo.getId())).extracting(GrupoMiembroResponse::getCumpleanos).contains(ana.getCumpleanos());

        entrarComo(usuario("Otra persona"), "ROLE_SUPERADMIN");
        assertThat(grupos.findJugadores(grupo.getId())).extracting(GrupoMiembroResponse::getCumpleanos).containsOnlyNulls();
    }

    @Test
    void elCumpleanosSePoneEnElPerfilPropio() {
        UsuarioProfileRequest datos = UsuarioProfileRequest.builder().nombre("Lucía").email(lucia.getEmail()).cumpleanos("02-29").build();
        assertThat(usuarios.updateProfile(datos).getCumpleanos()).isEqualTo("02-29");
        datos.setCumpleanos(null);
        assertThat(usuarios.updateProfile(datos).getCumpleanos()).isEqualTo("02-29");
        datos.setCumpleanos("02-30");
        assertThatThrownBy(() -> usuarios.updateProfile(datos)).isInstanceOf(BusinessException.class);
        datos.setCumpleanos("");
        assertThat(usuarios.updateProfile(datos).getCumpleanos()).isNull();
    }

    @Test
    void elDiaSeCalculaAlCambiarDeAnoYEnAnosNoBisiestos() {
        Usuario u = Usuario.builder().cumpleanos("01-02").build();
        assertThat(FechasEspecialesService.siguiente(u, LocalDate.of(2026, 12, 27))).isEqualTo("2027-01-02");
        assertThat(FechasEspecialesService.masCercano(u, LocalDate.of(2026, 12, 30))).isEqualTo("2027-01-02");
        u.setCumpleanos("02-29");
        assertThat(FechasEspecialesService.siguiente(u, LocalDate.of(2027, 1, 1))).isEqualTo("2027-02-28");
    }
}
