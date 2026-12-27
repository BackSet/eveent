package com.event.backend;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.time.DateTimeException;
import java.util.TimeZone;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ZonaHorariaTest {

    private final TimeZone original = TimeZone.getDefault();

    @AfterEach
    void restaurar() {
        TimeZone.setDefault(original);
    }

    @Test
    void usaEcuadorSiNoSeIndicaOtraYFallaSiNoExiste() {
        BackendApplication.usarZonaHoraria(null);
        assertThat(TimeZone.getDefault().getID()).isEqualTo("America/Guayaquil");
        BackendApplication.usarZonaHoraria("America/Lima");
        assertThat(TimeZone.getDefault().getID()).isEqualTo("America/Lima");
        assertThatThrownBy(() -> BackendApplication.usarZonaHoraria("Ecuador/Quito")).isInstanceOf(DateTimeException.class);
    }
}
