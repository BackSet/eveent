package com.event.backend.service;

import com.event.backend.dto.usuario.ContrasenaTemporalResponse;
import com.event.backend.dto.usuario.UsuarioResponse;
import com.event.backend.exception.BusinessException;
import com.event.backend.model.RolesSistema;
import com.event.backend.model.Usuario;
import com.event.backend.repository.PosicionesDeporteRepository;
import com.event.backend.repository.RolPermisoRepository;
import com.event.backend.repository.RolesSistemaRepository;
import com.event.backend.repository.UsuarioPosicionRepository;
import com.event.backend.repository.UsuarioRepository;
import com.event.backend.repository.UsuarioRolRepository;
import com.event.backend.security.GeneradorContrasenas;
import com.event.backend.security.SecurityService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Cada cuenta que crea un administrador nace con su propia contraseña. */
@ExtendWith(MockitoExtension.class)
class ContrasenaTemporalTest {

    private static final String FORMATO = "[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}";

    @Mock UsuarioRepository usuarioRepository;
    @Mock UsuarioRolRepository usuarioRolRepository;
    @Mock RolesSistemaRepository rolesSistemaRepository;
    @Mock RolPermisoRepository rolPermisoRepository;
    @Mock UsuarioPosicionRepository usuarioPosicionRepository;
    @Mock PosicionesDeporteRepository posicionesDeporteRepository;
    @Mock SecurityService securityService;
    @Mock AutoAceptacionService autoAceptacionService;

    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private UsuarioService service;

    @BeforeEach
    void setUp() {
        service = new UsuarioService(usuarioRepository, usuarioRolRepository, rolesSistemaRepository,
                rolPermisoRepository, encoder, new GeneradorContrasenas(), usuarioPosicionRepository,
                posicionesDeporteRepository, securityService, autoAceptacionService);
    }

    @Test
    void cadaCuentaNuevaRecibeUnaContrasenaDistintaYEsaEsLaQueSeGuarda() {
        when(usuarioRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(rolesSistemaRepository.findAllByNombreIn(any()))
                .thenReturn(List.of(RolesSistema.builder().id(1L).nombre("Jugador").build()));

        ContrasenaTemporalResponse ana = service.create(UsuarioResponse.builder().nombre("Ana").email("ana@x.com").build());
        ContrasenaTemporalResponse leo = service.create(UsuarioResponse.builder().nombre("Leo").email("leo@x.com").build());

        assertTrue(ana.contrasenaTemporal().matches(FORMATO));
        assertNotEquals(ana.contrasenaTemporal(), leo.contrasenaTemporal());
        ArgumentCaptor<Usuario> guardados = ArgumentCaptor.forClass(Usuario.class);
        verify(usuarioRepository, times(2)).save(guardados.capture());
        assertTrue(encoder.matches(ana.contrasenaTemporal(), guardados.getAllValues().get(0).getPasswordHash()));
        assertTrue(encoder.matches(leo.contrasenaTemporal(), guardados.getAllValues().get(1).getPasswordHash()));
    }

    @Test
    void generarUnaNuevaDejaSinUsoLaAnterior() {
        Usuario ana = Usuario.builder().id(2L).nombre("Ana").email("ana@x.com").passwordHash(encoder.encode("anterior")).build();
        when(securityService.getCurrentUserId()).thenReturn(1L);
        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(ana));
        when(usuarioRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        String nueva = service.generarContrasenaTemporal(2L).contrasenaTemporal();

        assertTrue(encoder.matches(nueva, ana.getPasswordHash()));
        assertFalse(encoder.matches("anterior", ana.getPasswordHash()));
    }

    @Test
    void laPropiaSeCambiaEnElPerfil() {
        when(securityService.getCurrentUserId()).thenReturn(1L);

        assertThrows(BusinessException.class, () -> service.generarContrasenaTemporal(1L));
        verify(usuarioRepository, never()).save(any());
    }
}
