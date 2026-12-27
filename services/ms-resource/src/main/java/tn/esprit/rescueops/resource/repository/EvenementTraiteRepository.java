package tn.esprit.rescueops.resource.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import tn.esprit.rescueops.resource.domain.EvenementTraite;

import java.util.UUID;

public interface EvenementTraiteRepository extends JpaRepository<EvenementTraite, UUID> {
}
