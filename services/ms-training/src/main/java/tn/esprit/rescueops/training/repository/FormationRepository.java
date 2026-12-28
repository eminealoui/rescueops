package tn.esprit.rescueops.training.repository;

import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.StatutFormation;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Collection;
import java.util.UUID;
import java.util.Optional;

public interface FormationRepository extends JpaRepository<Formation, UUID> {

    List<Formation> findByStatutOrderByTitreAsc(StatutFormation statut);

    Page<Formation> findByCreeParOrderByCreeLeDescIdDesc(String creePar, Pageable pageable);

    @Query(value = "select distinct f from InscriptionSession i join i.session s join s.formation f "
            + "where i.apprenantUserId = :apprenantUserId order by f.creeLe desc, f.id desc",
            countQuery = "select count(distinct f.id) from InscriptionSession i join i.session s join s.formation f "
                    + "where i.apprenantUserId = :apprenantUserId")
    Page<Formation> findInscritesPourApprenant(@Param("apprenantUserId") String apprenantUserId,
                                                Pageable pageable);

    Page<Formation> findAllByOrderByCreeLeDescIdDesc(Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select f from Formation f where f.id = :id")
    Optional<Formation> findByIdForUpdate(@Param("id") UUID id);
}
