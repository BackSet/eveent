package com.event.backend.repository;

import com.event.backend.model.Aviso;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AvisoRepository extends JpaRepository<Aviso, Long> {
    @EntityGraph(attributePaths = "autor")
    List<Aviso> findByConvocatoriaIdOrderByFechaDescIdDesc(Long convocatoriaId);
}
