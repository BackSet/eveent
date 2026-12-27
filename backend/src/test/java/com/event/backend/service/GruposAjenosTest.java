package com.event.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.event.backend.dto.grupo.GrupoRequest;
import com.event.backend.dto.grupo.GrupoResponse;
import com.event.backend.exception.ForbiddenException;
import com.event.backend.model.Grupo;
import com.event.backend.model.Usuario;
import com.event.backend.security.UserDetailsImpl;
import jakarta.persistence.EntityManager;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

/** Quien se registra como organizador solo alcanza sus propios grupos. */
@SpringBootTest
@Transactional
class GruposAjenosTest {

    private static final List<String> ORGANIZADOR = List.of("ver_grupos", "crear_grupos", "editar_grupos", "eliminar_grupos", "editar_convocatorias");

    @Autowired GrupoService grupos;
    @Autowired CuentaService cuentas;
    @Autowired ConvocatoriaAccessService acceso;
    @Autowired EntityManager em;

    private Usuario ana;
    private Grupo deAna;
    private Grupo ajeno;

    @BeforeEach
    void setUp() {
        ana = usuario("Ana");
        Usuario marco = usuario("Marco");
        deAna = grupo("De Ana", ana);
        ajeno = grupo("De Marco", marco);
        entrar(ORGANIZADOR);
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

    private Grupo grupo(String nombre, Usuario creador) {
        Grupo g = Grupo.builder().nombre(nombre).creadoPor(creador).miembros(new ArrayList<>(List.of(creador))).build();
        em.persist(g);
        return g;
    }

    private void entrar(List<String> permisos) {
        em.flush();
        UserDetailsImpl detalles = new UserDetailsImpl(ana, List.of(), permisos);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(detalles, null, detalles.getAuthorities()));
    }

    @Test
    void unOrganizadorSoloVeYGestionaLosSuyos() {
        assertThat(grupos.findAll()).singleElement().satisfies(g -> {
            assertThat(g.getId()).isEqualTo(deAna.getId());
            assertThat(g.getPuedeEditar()).isTrue();
            assertThat(g.getPuedeEliminar()).isTrue();
        });

        Long id = ajeno.getId();
        assertThatThrownBy(() -> grupos.findById(id)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> grupos.findJugadores(id)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> grupos.update(id, GrupoRequest.builder().nombre("Otro").build())).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> grupos.addJugador(id, ana.getId())).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> grupos.delete(id)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> cuentas.ver(id)).isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> acceso.assertCanUseGrupos(List.of(id))).isInstanceOf(ForbiddenException.class);
        assertThat(grupos.findSolicitudesPendientesGestionadas()).isEmpty();
    }

    @Test
    void elSuperadministradorLosVeTodos() {
        entrar(List.of("ver_grupos", "ROLE_SUPERADMIN"));
        assertThat(grupos.findAll()).extracting(GrupoResponse::getId).contains(deAna.getId(), ajeno.getId());
    }
}
