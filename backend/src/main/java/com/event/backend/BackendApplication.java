package com.event.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.time.ZoneId;
import java.util.TimeZone;

@SpringBootApplication
@EnableCaching
@EnableScheduling
public class BackendApplication {

	public static void main(String[] args) {
		usarZonaHoraria(System.getenv("APP_TIMEZONE"));
		SpringApplication.run(BackendApplication.class, args);
	}

	/**
	 * Los partidos se guardan con la hora local, sin zona. El servidor suele ir en UTC, y sin esto un
	 * partido de las 20:00 en Ecuador empezaría para él a las 15:00.
	 */
	static void usarZonaHoraria(String zona) {
		TimeZone.setDefault(TimeZone.getTimeZone(ZoneId.of(zona == null || zona.isBlank() ? "America/Guayaquil" : zona.trim())));
	}

}
