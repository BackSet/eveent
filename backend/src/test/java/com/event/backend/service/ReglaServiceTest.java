package com.event.backend.service;

import com.event.backend.dto.convocatoria.ConvocatoriaResponse;
import com.event.backend.dto.regla.ReglaRequest;
import com.event.backend.exception.BusinessException;
import com.event.backend.model.ConfiguracionRecurrente;
import com.event.backend.model.Convocatoria;
import com.event.backend.model.Grupo;
import com.event.backend.model.Regla;
import com.event.backend.model.TipoRegla;
import com.event.backend.model.Usuario;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import com.event.backend.repository.ReglaRepository;
import com.event.backend.security.SecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ReglaServiceTest {

    private static final LocalDateTime AYER = LocalDateTime.now().minusDays(1);

    @Mock ReglaRepository reglaRepository;
    @Mock ConvocatoriaGrupoEquipoRepository convocatoriaGrupoEquipoRepository;
    @Mock SecurityService securityService;

    @InjectMocks ReglaService service;

    private final Grupo grupo = Grupo.builder().id(5L).nombre("Los del jueves").build();
    private final ConfiguracionRecurrente fijo = ConfiguracionRecurrente.builder().id(3L).build();
    private final Convocatoria partido = Convocatoria.builder().id(1L).grupo(grupo).configuracionRecurrente(fijo).build();

    @BeforeEach
    void setUp() {
        when(securityService.getCurrentUser()).thenReturn(Usuario.builder().id(7L).build());
    }

    private static Regla llegada(long id, int minutos) {
        return Regla.builder().id(id).tipo(TipoRegla.LLEGADA).minutosAntes(minutos).fechaActualizacion(AYER).build();
    }

    @Test
    void laHoraDeLlegadaDelPartidoMandaSobreLaDelGrupo() {
        Regla delGrupo = llegada(1, 15);
        delGrupo.setGrupo(grupo);
        Regla calzado = Regla.builder().id(2L).tipo(TipoRegla.TRAER).texto("Pupillos").grupo(grupo).build();
        Regla delPartido = llegada(3, 5);
        delPartido.setConvocatoria(partido);
        when(reglaRepository.findAplicables(List.of(1L), List.of(3L), List.of(5L)))
                .thenReturn(List.of(delGrupo, calzado, delPartido));

        assertThat(service.aplicables(partido)).containsExactly(delPartido, calzado);
    }

    @Test
    void cadaPartidoDeLaListaTomaSuPropiaHoraDeLlegada() {
        Regla delFijo = llegada(1, 10);
        delFijo.setConfiguracionRecurrente(fijo);
        Regla delGrupo = llegada(2, 30);
        delGrupo.setGrupo(grupo);
        when(reglaRepository.findAplicables(anyCollection(), anyCollection(), anyCollection()))
                .thenReturn(List.of(delGrupo, delFijo));
        ConvocatoriaResponse conFijoYGrupo = ConvocatoriaResponse.builder().id(1L).configuracionRecurrenteId(3L).grupoId(5L).build();
        ConvocatoriaResponse soloGrupo = ConvocatoriaResponse.builder().id(2L).grupoId(5L).build();
        ConvocatoriaResponse suelto = ConvocatoriaResponse.builder().id(4L).build();

        service.conMinutosAntes(List.of(conFijoYGrupo, soloGrupo, suelto));

        assertThat(conFijoYGrupo.getMinutosAntes()).isEqualTo(10);
        assertThat(soloGrupo.getMinutosAntes()).isEqualTo(30);
        assertThat(suelto.getMinutosAntes()).isNull();
    }

    @Test
    @SuppressWarnings("unchecked")
    void soloCambiaLaFechaDeLasReglasQueCambian() {
        Regla igual = Regla.builder().id(1L).tipo(TipoRegla.TRAER).texto("Pupillos").obligatoria(true).fechaActualizacion(AYER).build();
        Regla editada = Regla.builder().id(2L).tipo(TipoRegla.NO_TRAER).texto("Pupos").fechaActualizacion(AYER).build();
        Regla quitada = Regla.builder().id(3L).tipo(TipoRegla.OTRA).texto("Pagar antes").fechaActualizacion(AYER).build();
        when(reglaRepository.findByConvocatoriaIdOrderByOrdenAscIdAsc(1L)).thenReturn(List.of(igual, editada, quitada));

        service.guardarDeConvocatoria(partido, List.of(
                ReglaRequest.builder().id(1L).tipo(TipoRegla.TRAER).texto(" Pupillos ").motivo("").obligatoria(true).build(),
                ReglaRequest.builder().id(2L).tipo(TipoRegla.NO_TRAER).texto("Pupos").motivo("Dañan el césped").build(),
                ReglaRequest.builder().tipo(TipoRegla.LLEGADA).minutosAntes(5).build()));

        assertThat(igual.getFechaActualizacion()).isEqualTo(AYER);
        assertThat(editada.getFechaActualizacion()).isAfter(AYER);
        ArgumentCaptor<List<Regla>> guardadas = ArgumentCaptor.forClass(List.class);
        verify(reglaRepository).saveAll(guardadas.capture());
        Regla nueva = guardadas.getValue().get(2);
        assertThat(nueva.getConvocatoria()).isSameAs(partido);
        assertThat(nueva.getMinutosAntes()).isEqualTo(5);
        ArgumentCaptor<Collection<Regla>> borradas = ArgumentCaptor.forClass(Collection.class);
        verify(reglaRepository).deleteAll(borradas.capture());
        assertThat(borradas.getValue()).containsExactly(quitada);
    }

    @Test
    void rechazaReglasIncompletasORepetidas() {
        ReglaRequest llegada = ReglaRequest.builder().tipo(TipoRegla.LLEGADA).minutosAntes(5).build();
        assertThatThrownBy(() -> service.guardarDeConvocatoria(partido, List.of(llegada, llegada)))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.guardarDeConvocatoria(partido,
                List.of(ReglaRequest.builder().tipo(TipoRegla.LLEGADA).build())))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.guardarDeConvocatoria(partido,
                List.of(ReglaRequest.builder().tipo(TipoRegla.TRAER).texto("  ").build())))
                .isInstanceOf(BusinessException.class);
        verify(reglaRepository, never()).saveAll(any());
    }
}
