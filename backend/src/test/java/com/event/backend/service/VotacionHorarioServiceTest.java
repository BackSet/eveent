package com.event.backend.service;

import com.event.backend.dto.votacion.VotacionRequest;
import com.event.backend.dto.votacion.VotoPublicoRequest;
import com.event.backend.exception.BusinessException;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.model.*;
import com.event.backend.repository.*;
import com.event.backend.security.SecurityService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDateTime;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Reglas de la votación de horarios: conteo, cierre automático/manual, empates y permisos. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class VotacionHorarioServiceTest {

    @Mock VotacionHorarioRepository votacionRepository;
    @Mock VotacionVotanteRepository votanteRepository;
    @Mock DeporteRepository deporteRepository;
    @Mock GrupoRepository grupoRepository;
    @Mock GrupoJugadorRepository grupoJugadorRepository;
    @Mock ConvocatoriaRepository convocatoriaRepository;
    @Mock AsistenciaService asistenciaService;
    @Mock ConvocatoriaAccessService convocatoriaAccessService;
    @Mock SecurityService securityService;

    @InjectMocks VotacionHorarioService service;

    private Usuario ana;
    private Usuario beto;
    private Usuario caro;
    private VotacionHorario votacion;
    private VotacionOpcion op10;
    private VotacionOpcion op11;
    private VotacionOpcion op12;
    private final List<VotacionVotante> votantes = new ArrayList<>();

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        ana = Usuario.builder().id(1L).nombre("Ana").build();
        beto = Usuario.builder().id(2L).nombre("Beto").build();
        caro = Usuario.builder().id(3L).nombre("Caro").build();
        Grupo grupo = Grupo.builder().id(5L).nombre("Los del jueves").creadoPor(ana)
                .miembros(new ArrayList<>(List.of(ana, beto, caro))).build();
        Deporte futbol = Deporte.builder().id(1L).nombre("Fútbol").build();

        LocalDateTime base = LocalDateTime.now().plusDays(3).withHour(19).withMinute(0).withSecond(0).withNano(0);
        votacion = VotacionHorario.builder()
                .id(40L).token("tok").titulo("Partido").deporte(futbol).grupo(grupo).creadoPor(ana)
                .cupoMaximo(10).duracionMinutos(90).horasLimiteAntes(2)
                .modoCierre(ModoCierreVotacion.AUTOMATICO)
                .cierraEn(LocalDateTime.now().minusMinutes(1))
                .build();
        op10 = opcion(10L, base);
        op11 = opcion(11L, base.plusHours(1));
        op12 = opcion(12L, base.plusDays(1));
        votacion.getOpciones().addAll(List.of(op10, op11, op12));

        when(votacionRepository.findById(40L)).thenReturn(Optional.of(votacion));
        when(votacionRepository.findByToken("tok")).thenReturn(Optional.of(votacion));
        when(votacionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(votanteRepository.findByVotacionIdOrderByFechaVotoAsc(40L)).thenAnswer(inv -> votantes);
        when(votanteRepository.save(any())).thenAnswer(inv -> {
            VotacionVotante v = inv.getArgument(0);
            if (v.getId() == null) v.setId(100L + votantes.size());
            if (!votantes.contains(v)) votantes.add(v);
            return v;
        });
        when(convocatoriaRepository.save(any())).thenAnswer(inv -> {
            Convocatoria c = inv.getArgument(0);
            c.setId(99L);
            return c;
        });
        when(securityService.isSuperAdmin()).thenReturn(false);
        when(securityService.hasAuthority("crear_convocatorias")).thenReturn(true);
        when(grupoJugadorRepository.existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(anyLong(), anyLong(), anyList()))
                .thenReturn(false);
        comoUsuario(ana);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private VotacionOpcion opcion(Long id, LocalDateTime fecha) {
        return VotacionOpcion.builder().id(id).votacion(votacion).fechaHora(fecha).build();
    }

    private void comoUsuario(Usuario u) {
        when(securityService.getCurrentUserId()).thenReturn(u.getId());
        when(securityService.getCurrentUser()).thenReturn(u);
    }

    private void voto(Usuario usuario, String externo, VotacionOpcion... opciones) {
        votantes.add(VotacionVotante.builder()
                .id(200L + votantes.size()).votacion(votacion).usuario(usuario).nombreExterno(externo)
                .opciones(new HashSet<>(List.of(opciones)))
                .fechaVoto(LocalDateTime.now().minusMinutes(30 - votantes.size()))
                .build());
    }

    @Test
    void votoMultipleCuentaCadaHorarioMarcado() {
        voto(beto, null, op10, op11);
        voto(caro, null, op11);
        assertThat(VotacionHorarioService.ganadoras(votacion, votantes)).containsExactly(op11);
    }

    @Test
    void cierreAutomaticoConGanadorUnicoCreaLaConvocatoriaYConfirmaASusVotantes() {
        voto(beto, null, op10, op11);
        voto(caro, null, op11);
        voto(null, "Invitado", op11, op12);

        service.cerrarVencida(40L);

        ArgumentCaptor<Convocatoria> conv = ArgumentCaptor.forClass(Convocatoria.class);
        verify(convocatoriaRepository).save(conv.capture());
        assertThat(conv.getValue().getFechaHora()).isEqualTo(op11.getFechaHora());
        assertThat(conv.getValue().getEstado()).isEqualTo(EstadoConvocatoria.ABIERTA);
        assertThat(conv.getValue().getTipoInvitacion()).isEqualTo(TipoInvitacion.GRUPO);
        assertThat(conv.getValue().getCreadoPor()).isEqualTo(ana);
        assertThat(conv.getValue().getFechaLimiteInscripcion()).isEqualTo(op11.getFechaHora().minusHours(2));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<AsistenciaService.VotanteGanador>> ganadores = ArgumentCaptor.forClass(List.class);
        verify(asistenciaService).registrarDesdeVotacion(eq(conv.getValue()), ganadores.capture(), anyCollection(), eq(ana));
        assertThat(ganadores.getValue()).extracting(AsistenciaService.VotanteGanador::usuario)
                .containsExactly(beto, caro, null);
        assertThat(ganadores.getValue().get(2).nombreExterno()).isEqualTo("Invitado");

        assertThat(votacion.getEstado()).isEqualTo(EstadoVotacion.RESUELTA);
        assertThat(votacion.getOpcionGanadora()).isEqualTo(op11);
        assertThat(votacion.getConvocatoria().getId()).isEqualTo(99L);
    }

    @Test
    void empateQuedaPendienteDeDecision() {
        voto(beto, null, op10);
        voto(caro, null, op11);

        service.cerrarVencida(40L);

        assertThat(votacion.getEstado()).isEqualTo(EstadoVotacion.PENDIENTE_DECISION);
        verify(convocatoriaRepository, never()).save(any());
    }

    @Test
    void sinVotosQuedaPendienteDeDecision() {
        service.cerrarVencida(40L);
        assertThat(votacion.getEstado()).isEqualTo(EstadoVotacion.PENDIENTE_DECISION);
        verify(convocatoriaRepository, never()).save(any());
    }

    @Test
    void ganadorYaPasadoQuedaPendienteDeDecision() {
        op10.setFechaHora(LocalDateTime.now().minusHours(1));
        voto(beto, null, op10);
        service.cerrarVencida(40L);
        assertThat(votacion.getEstado()).isEqualTo(EstadoVotacion.PENDIENTE_DECISION);
        verify(convocatoriaRepository, never()).save(any());
    }

    @Test
    void modoManualQuedaPendienteYElOrganizadorElige() {
        votacion.setModoCierre(ModoCierreVotacion.MANUAL);
        voto(beto, null, op10);

        service.cerrar(40L);
        assertThat(votacion.getEstado()).isEqualTo(EstadoVotacion.PENDIENTE_DECISION);
        verify(convocatoriaRepository, never()).save(any());

        service.resolver(40L, 12L);
        assertThat(votacion.getEstado()).isEqualTo(EstadoVotacion.RESUELTA);
        assertThat(votacion.getOpcionGanadora()).isEqualTo(op12);
        verify(asistenciaService).registrarDesdeVotacion(any(), eq(List.of()), anyCollection(), eq(ana));
    }

    @Test
    void votoPorEnlaceConElMismoTokenSeEditaEnLugarDeDuplicarse() {
        votacion.setCierraEn(LocalDateTime.now().plusHours(1));
        when(votanteRepository.findByVotacionIdAndTokenHash(eq(40L), anyString()))
                .thenAnswer(inv -> votantes.stream()
                        .filter(v -> inv.getArgument(1).equals(v.getTokenHash()))
                        .findFirst());

        service.votarPublico("tok", new VotoPublicoRequest("Invitado", "token-de-mi-navegador-123", List.of(10L, 11L)));
        service.votarPublico("tok", new VotoPublicoRequest("Invitado", "token-de-mi-navegador-123", List.of(12L)));

        assertThat(votantes).hasSize(1);
        VotacionVotante v = votantes.get(0);
        assertThat(v.getOpciones()).containsExactly(op12);
        assertThat(v.getTokenHash()).isEqualTo(InvitacionService.sha256("token-de-mi-navegador-123"));
        assertThat(v.getUsuario()).isNull();
    }

    @Test
    void noSePuedeVotarConLaVotacionCerrada() {
        votacion.setEstado(EstadoVotacion.PENDIENTE_DECISION);
        comoUsuario(beto);
        assertThatThrownBy(() -> service.votar(40L, List.of(10L)))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("cerrada");
    }

    @Test
    void unMiembroQueNoOrganizaNoPuedeCerrarResolverNiCancelar() {
        votacion.setCierraEn(LocalDateTime.now().plusHours(1));
        comoUsuario(beto);
        assertThatThrownBy(() -> service.cerrar(40L)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.resolver(40L, 10L)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> service.cancelar(40L)).isInstanceOf(ForbiddenException.class);
        assertThat(votacion.getEstado()).isEqualTo(EstadoVotacion.ABIERTA);
    }

    @Test
    void crearExigeOrganizarElGrupoYDosHorariosDistintos() {
        LocalDateTime h = LocalDateTime.now().plusDays(2).withSecond(0).withNano(0);
        VotacionRequest request = VotacionRequest.builder()
                .deporteId(1L).grupoId(5L).modoCierre(ModoCierreVotacion.MANUAL)
                .horarios(List.of(h, h))
                .build();

        doThrow(new ForbiddenException("Solo puedes usar grupos que organizas."))
                .when(convocatoriaAccessService).assertCanUseGrupos(List.of(5L));
        assertThatThrownBy(() -> service.crear(request)).isInstanceOf(ForbiddenException.class);

        reset(convocatoriaAccessService);
        when(deporteRepository.findById(1L)).thenReturn(Optional.of(votacion.getDeporte()));
        when(grupoRepository.findById(5L)).thenReturn(Optional.of(votacion.getGrupo()));
        assertThatThrownBy(() -> service.crear(request))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("dos horarios distintos");
    }

    @Test
    void crearEnAutomaticoExigeUnCierreAnteriorAlPrimerHorario() {
        LocalDateTime h = LocalDateTime.now().plusDays(2).withSecond(0).withNano(0);
        when(deporteRepository.findById(1L)).thenReturn(Optional.of(votacion.getDeporte()));
        when(grupoRepository.findById(5L)).thenReturn(Optional.of(votacion.getGrupo()));
        VotacionRequest request = VotacionRequest.builder()
                .deporteId(1L).grupoId(5L).modoCierre(ModoCierreVotacion.AUTOMATICO)
                .horarios(List.of(h, h.plusHours(2)))
                .build();

        assertThatThrownBy(() -> service.crear(request)).hasMessageContaining("cuándo se cierra");

        request.setCierraEn(h.plusHours(1));
        assertThatThrownBy(() -> service.crear(request)).hasMessageContaining("antes del primer horario");

        request.setCierraEn(h.minusHours(3));
        var response = service.crear(request);
        assertThat(response.getOpciones()).hasSize(2);
        assertThat(response.getPuedeGestionar()).isTrue();
    }
}
