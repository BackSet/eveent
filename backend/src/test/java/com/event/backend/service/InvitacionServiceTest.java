package com.event.backend.service;

import com.event.backend.dto.asistencia.AsistenciaResponse;
import com.event.backend.dto.invitacion.*;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.model.*;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.ConvocatoriaRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.repository.InvitacionRepository;
import com.event.backend.security.SecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class InvitacionServiceTest {

    @Mock InvitacionRepository invitacionRepository;
    @Mock ConvocatoriaRepository convocatoriaRepository;
    @Mock GrupoRepository grupoRepository;
    @Mock AsistenciaRepository asistenciaRepository;
    @Mock AsistenciaService asistenciaService;
    @Mock GrupoService grupoService;
    @Mock ConvocatoriaAccessService convocatoriaAccessService;
    @Mock SecurityService securityService;
    @Mock ReglaService reglaService;
    @Mock AvisoService avisoService;
    @Mock CobroPartidoService cobroPartidoService;
    @Mock RetoService retoService;
    @Spy CupoService cupoService = new CupoService(null, null);

    @InjectMocks InvitacionService service;

    private final Usuario organizador = Usuario.builder().id(1L).nombre("Org").build();
    private final Usuario jugador = Usuario.builder().id(2L).nombre("Jugador").build();
    private Grupo grupo;
    private Convocatoria convocatoria;

    @BeforeEach
    void setUp() {
        grupo = Grupo.builder().id(10L).nombre("Fútbol martes").build();
        convocatoria = Convocatoria.builder()
                .id(5L)
                .titulo("Partido")
                .estado(EstadoConvocatoria.ABIERTA)
                .fechaHora(LocalDateTime.now().plusDays(2))
                .creadoPor(organizador)
                .tipoInvitacion(TipoInvitacion.GRUPO)
                .grupo(grupo)
                .cupoMaximo(10)
                .build();
        when(convocatoriaRepository.findById(5L)).thenReturn(Optional.of(convocatoria));
        when(invitacionRepository.save(any(Invitacion.class))).thenAnswer(inv -> inv.getArgument(0));
        when(invitacionRepository.findFirstByConvocatoriaIdAndCreadoPorIdAndActivoTrueOrderByIdDesc(anyLong(), anyLong()))
                .thenReturn(Optional.empty());
    }

    private Invitacion invitacion(Usuario creador, boolean unionDirecta) {
        Invitacion i = Invitacion.builder()
                .id(99L)
                .token("tok")
                .convocatoria(convocatoria)
                .creadoPor(creador)
                .grupo(grupo)
                .unionDirecta(unionDirecta)
                .build();
        when(invitacionRepository.findByToken("tok")).thenReturn(Optional.of(i));
        return i;
    }

    private AsistenciaResponse confirmada() {
        AsistenciaResponse r = new AsistenciaResponse();
        r.setId(3L);
        r.setEstado(EstadoAsistencia.ASISTIRE);
        return r;
    }

    // ── Crear enlace ────────────────────────────────────────────────────

    @Test
    void organizadorCreaEnlaceConUnionDirecta() {
        when(securityService.getCurrentUser()).thenReturn(organizador);
        when(convocatoriaAccessService.canManageAttendance(convocatoria, 1L)).thenReturn(true);
        when(convocatoriaAccessService.isOwnerOrSuperAdmin(convocatoria, 1L)).thenReturn(true);

        InvitacionResponse res = service.crear(5L, null);

        assertThat(res.getUnionDirecta()).isTrue();
        assertThat(res.getGrupoId()).isEqualTo(10L);
        assertThat(res.getPath()).startsWith("/i/");
        assertThat(res.getToken()).hasSizeGreaterThanOrEqualTo(40);
    }

    @Test
    void reutilizaElEnlaceActivoDelMismoCreador() {
        when(securityService.getCurrentUser()).thenReturn(organizador);
        when(convocatoriaAccessService.canManageAttendance(convocatoria, 1L)).thenReturn(true);
        Invitacion existente = Invitacion.builder().token("existente").convocatoria(convocatoria)
                .creadoPor(organizador).grupo(grupo).build();
        when(invitacionRepository.findFirstByConvocatoriaIdAndCreadoPorIdAndActivoTrueOrderByIdDesc(5L, 1L))
                .thenReturn(Optional.of(existente));

        assertThat(service.crear(5L, null).getToken()).isEqualTo("existente");
    }

    @Test
    void jugadorSinConfirmarNoPuedeCrearEnlace() {
        when(securityService.getCurrentUser()).thenReturn(jugador);
        when(securityService.hasAuthority("invitar_externos")).thenReturn(true);
        when(asistenciaRepository.findByConvocatoriaIdAndUsuarioId(5L, 2L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.crear(5L, null)).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void jugadorSinPermisoNoPuedeCrearEnlace() {
        when(securityService.getCurrentUser()).thenReturn(jugador);
        when(securityService.hasAuthority("invitar_externos")).thenReturn(false);

        assertThatThrownBy(() -> service.crear(5L, null)).isInstanceOf(ForbiddenException.class);
    }

    @Test
    void jugadorConfirmadoCreaEnlaceQueGeneraSolicitud() {
        when(securityService.getCurrentUser()).thenReturn(jugador);
        when(securityService.hasAuthority("invitar_externos")).thenReturn(true);
        when(asistenciaRepository.findByConvocatoriaIdAndUsuarioId(5L, 2L)).thenReturn(Optional.of(
                Asistencia.builder().estado(EstadoAsistencia.ASISTIRE).build()));

        assertThat(service.crear(5L, null).getUnionDirecta()).isFalse();
    }

    // ── Estado del enlace ───────────────────────────────────────────────

    @Test
    void estadoDelEnlaceSegunCupoFechaLimiteYCancelacion() {
        Invitacion i = invitacion(organizador, true);
        assertThat(service.estado(i, 10)).isEqualTo(InvitacionPublicaResponse.Estado.COMPLETA);
        assertThat(service.estado(i, 3)).isEqualTo(InvitacionPublicaResponse.Estado.VALIDA);

        convocatoria.setFechaLimiteInscripcion(LocalDateTime.now().minusMinutes(1));
        assertThat(service.estado(i, 3)).isEqualTo(InvitacionPublicaResponse.Estado.CERRADA);

        convocatoria.setEstado(EstadoConvocatoria.CANCELADA);
        assertThat(service.estado(i, 3)).isEqualTo(InvitacionPublicaResponse.Estado.CANCELADA);
    }

    // ── Invitado sin cuenta ─────────────────────────────────────────────

    @Test
    void invitadoSinCuentaRecibeCodigoYSeGuardaSoloSuHash() {
        Invitacion i = invitacion(organizador, true);
        when(asistenciaService.registrarInvitadoExterno(eq(i), anyString(), anyString(), anyString()))
                .thenAnswer(inv -> Asistencia.builder().id(7L).estado(EstadoAsistencia.ASISTIRE).build());

        InvitadoExternoResponse res = service.apuntarInvitado("tok", new InvitadoExternoRequest(" Luis ", "+34 600 000 000"));

        ArgumentCaptor<String> hash = ArgumentCaptor.forClass(String.class);
        verify(asistenciaService).registrarInvitadoExterno(eq(i), eq("Luis"), eq("+34 600 000 000"), hash.capture());
        assertThat(res.getCodigoCancelacion()).isNotBlank();
        assertThat(hash.getValue()).isEqualTo(InvitacionService.sha256(res.getCodigoCancelacion()));
        assertThat(i.getUsos()).isEqualTo(1);
    }

    @Test
    void invitadoNoPuedeApuntarseFueraDePlazo() {
        invitacion(organizador, true);
        convocatoria.setFechaLimiteInscripcion(LocalDateTime.now().minusHours(1));

        assertThatThrownBy(() -> service.apuntarInvitado("tok", new InvitadoExternoRequest("Luis", "600000000")))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("fecha límite");
        verifyNoInteractions(asistenciaService);
    }

    @Test
    void convocatoriaCompletaSinListaDeEsperaRechazaAlInvitado() {
        invitacion(organizador, true);
        convocatoria.setManejoExcedente("RECHAZAR");
        when(asistenciaRepository.countByConvocatoriaIdAndEstado(5L, EstadoAsistencia.ASISTIRE)).thenReturn(10L);

        assertThatThrownBy(() -> service.apuntarInvitado("tok", new InvitadoExternoRequest("Luis", "600000000")))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("completa");
    }

    @Test
    void cancelarConCodigoCorrectoLiberaLaPlaza() {
        Invitacion i = invitacion(organizador, true);
        Asistencia a = Asistencia.builder().id(7L).invitacion(i).convocatoria(convocatoria)
                .codigoCancelacionHash(InvitacionService.sha256("secreto")).build();
        when(asistenciaRepository.findById(7L)).thenReturn(Optional.of(a));

        service.cancelarInvitado("tok", 7L, "secreto");

        verify(asistenciaService).cancelarInvitadoExterno(a);
    }

    @Test
    void cancelarConCodigoOEnlaceIncorrectoSeRechaza() {
        Invitacion i = invitacion(organizador, true);
        Asistencia a = Asistencia.builder().id(7L).invitacion(i).convocatoria(convocatoria)
                .codigoCancelacionHash(InvitacionService.sha256("secreto")).build();
        when(asistenciaRepository.findById(7L)).thenReturn(Optional.of(a));

        assertThatThrownBy(() -> service.cancelarInvitado("tok", 7L, "otro")).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.cancelarInvitado("otro-token", 7L, "secreto")).isInstanceOf(ForbiddenException.class);
        verify(asistenciaService, never()).cancelarInvitadoExterno(any());
    }

    // ── Usuario con cuenta ──────────────────────────────────────────────

    @Test
    void aceptarEnlaceDelOrganizadorUneDirectamenteAlGrupo() {
        Invitacion i = invitacion(organizador, true);
        when(securityService.getCurrentUser()).thenReturn(jugador);
        when(asistenciaService.confirmarPorInvitacion(i, jugador)).thenReturn(confirmada());

        AceptarInvitacionResponse res = service.aceptar("tok", new AceptarInvitacionRequest(true));

        verify(grupoService).unirPorInvitacion(grupo, jugador, organizador);
        assertThat(res.getGrupo()).isEqualTo(AceptarInvitacionResponse.ResultadoGrupo.UNIDO);
    }

    @Test
    void aceptarEnlaceDeUnJugadorCreaSolicitud() {
        Usuario otro = Usuario.builder().id(3L).nombre("Otro").build();
        Invitacion i = invitacion(otro, false);
        when(securityService.getCurrentUser()).thenReturn(jugador);
        when(asistenciaService.confirmarPorInvitacion(i, jugador)).thenReturn(confirmada());

        AceptarInvitacionResponse res = service.aceptar("tok", new AceptarInvitacionRequest(true));

        verify(grupoService).solicitarUnion(grupo, jugador, otro);
        verify(grupoService, never()).unirPorInvitacion(any(), any(), any());
        assertThat(res.getGrupo()).isEqualTo(AceptarInvitacionResponse.ResultadoGrupo.SOLICITUD_ENVIADA);
    }

    @Test
    void aceptarSinQuererUnirseNoTocaElGrupo() {
        Invitacion i = invitacion(organizador, true);
        when(securityService.getCurrentUser()).thenReturn(jugador);
        when(asistenciaService.confirmarPorInvitacion(i, jugador)).thenReturn(confirmada());

        AceptarInvitacionResponse res = service.aceptar("tok", new AceptarInvitacionRequest(false));

        verifyNoInteractions(grupoService);
        assertThat(res.getGrupo()).isEqualTo(AceptarInvitacionResponse.ResultadoGrupo.SIN_GRUPO);
    }
}
