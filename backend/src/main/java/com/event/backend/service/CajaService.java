package com.event.backend.service;

import com.event.backend.exception.BusinessException;
import com.event.backend.model.Cobro;
import com.event.backend.repository.AporteRepository;
import com.event.backend.repository.CobroRepository;
import com.event.backend.repository.MovimientoCajaRepository;
import com.event.backend.security.SecurityService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

/** Lo que otros servicios necesitan saber de las cuentas de un grupo. Quién puede hacer qué lo comprueba quien llama. */
@Service
@RequiredArgsConstructor
@Transactional
public class CajaService {

    private final CobroRepository cobroRepository;
    private final AporteRepository aporteRepository;
    private final MovimientoCajaRepository movimientoRepository;
    private final SecurityService securityService;

    /** Dinero que tiene el grupo. Negativo si alguien ha puesto dinero que el grupo le debe. */
    @Transactional(readOnly = true)
    public BigDecimal saldo(Long grupoId) {
        return movimientoRepository.sumNeto(grupoId)
                .add(aporteRepository.sumEnCaja(grupoId))
                .subtract(cobroRepository.sumCostosCerrados(grupoId));
    }

    @Transactional(readOnly = true)
    public BigDecimal reservado(Long grupoId) {
        return cobroRepository.sumReservado(grupoId);
    }

    /** Al borrar un partido se borran sus cobros, salvo que haya pagos: ese dinero sigue en las cuentas del grupo. */
    public void alEliminarPartido(Long convocatoriaId) {
        for (Cobro c : cobroRepository.findByConvocatoriaIdOrderById(convocatoriaId)) {
            soltar(c);
        }
        // Quien elimina el partido sigue con consultas que vacían la sesión.
        cobroRepository.flush();
    }

    /** El partido ya no se cobra aquí. Si hay pagos, el cobro se queda en las cuentas del grupo sin partido. */
    void soltar(Cobro c) {
        if (c.isCerrado() || tienePagos(c)) {
            c.setConvocatoria(null);
            c.setCostoTotal(null);
            cobroRepository.save(c);
        } else {
            cobroRepository.delete(c);
        }
    }

    /** Borrar un grupo borra sus cuentas: antes hay que dejar la caja en cero y sin pagos a medias. */
    @Transactional(readOnly = true)
    public void assertSinDinero(Long grupoId) {
        Long userId = securityService.getCurrentUserId();
        // No se le puede decir a nadie que hay dinero de su sorpresa.
        boolean pagosSinCerrar = cobroRepository.findByGrupoIdOrderByIdDesc(grupoId).stream()
                .filter(c -> !c.esSorpresaPara(userId))
                .anyMatch(c -> !c.isCerrado() && tienePagos(c));
        if (pagosSinCerrar || saldo(grupoId).signum() != 0) {
            throw new BusinessException("Este grupo tiene dinero en sus cuentas. Cierra lo pendiente y deja la caja en cero antes de eliminarlo.");
        }
    }

    public boolean tienePagos(Cobro c) {
        return aporteRepository.existsByCobroIdAndPagadoGreaterThan(c.getId(), BigDecimal.ZERO);
    }
}
