package com.event.backend.service;

import com.event.backend.exception.ForbiddenException;
import com.event.backend.model.RolGrupo;
import com.event.backend.repository.AsistenciaRepository;
import com.event.backend.repository.ConvocatoriaGrupoEquipoRepository;
import com.event.backend.repository.GrupoJugadorRepository;
import com.event.backend.repository.GrupoRepository;
import com.event.backend.repository.UsuarioPosicionRepository;
import com.event.backend.security.SecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Un jugador-organizador solo puede dirigir eventos a los grupos que organiza. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ConvocatoriaAccessServiceTest {

    @Mock SecurityService securityService;
    @Mock AsistenciaRepository asistenciaRepository;
    @Mock GrupoRepository grupoRepository;
    @Mock UsuarioPosicionRepository usuarioPosicionRepository;
    @Mock GrupoJugadorRepository grupoJugadorRepository;
    @Mock ConvocatoriaGrupoEquipoRepository convocatoriaGrupoEquipoRepository;

    @InjectMocks ConvocatoriaAccessService service;

    private static final Long USER_ID = 7L;
    private static final List<RolGrupo> ROLES_ORGANIZA = List.of(RolGrupo.CREADOR, RolGrupo.ORGANIZADOR);

    @BeforeEach
    void setUp() {
        when(securityService.getCurrentUserId()).thenReturn(USER_ID);
        when(securityService.isSuperAdmin()).thenReturn(false);
        when(securityService.hasAnyAuthority(any(String[].class))).thenReturn(false);
        when(grupoJugadorRepository.existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(anyLong(), anyLong(), anyList()))
                .thenReturn(false);
    }

    @Test
    void sinGruposNoValidaNada() {
        assertThatCode(() -> service.assertCanUseGrupos(List.of())).doesNotThrowAnyException();
        assertThatCode(() -> service.assertCanUseGrupos(null)).doesNotThrowAnyException();
    }

    @Test
    void permiteGrupoQueOrganiza() {
        when(grupoJugadorRepository.existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(10L, USER_ID, ROLES_ORGANIZA))
                .thenReturn(true);

        assertThatCode(() -> service.assertCanUseGrupos(List.of(10L))).doesNotThrowAnyException();
    }

    @Test
    void rechazaGrupoAjeno() {
        assertThatThrownBy(() -> service.assertCanUseGrupos(List.of(99L)))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    void equiposPorGrupoBastaConOrganizarUno() {
        when(grupoJugadorRepository.existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(10L, USER_ID, ROLES_ORGANIZA))
                .thenReturn(true);

        assertThatCode(() -> service.assertCanUseGrupos(List.of(10L, 99L))).doesNotThrowAnyException();
    }

    @Test
    void gestorGlobalPuedeUsarCualquierGrupo() {
        when(securityService.hasAnyAuthority("editar_convocatorias", "editar_grupos")).thenReturn(true);

        assertThatCode(() -> service.assertCanUseGrupos(List.of(99L))).doesNotThrowAnyException();
        verify(grupoJugadorRepository, never()).existsByIdGrupoIdAndIdUsuarioIdAndRolGrupoIn(anyLong(), anyLong(), anyList());
    }
}
