package tn.esprit.rescueops.resource.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.BatchSize;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Équipe de secours : membres, compétences et chef (identifiant Keycloak). */
@Entity
@Table(name = "equipe_secours")
@Getter
@Setter
public class EquipeSecours {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 100)
    private String nom;

    @Column(name = "chef_user_id", length = 36)
    private String chefUserId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private StatutEquipe statut;

    @ElementCollection
    @CollectionTable(name = "equipe_competence", joinColumns = @JoinColumn(name = "equipe_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "competence", nullable = false, length = 30)
    @BatchSize(size = 50)
    private Set<Competence> competences = new HashSet<>();

    @ElementCollection
    @CollectionTable(name = "equipe_membre", joinColumns = @JoinColumn(name = "equipe_id"))
    @OrderColumn(name = "ordre")
    @BatchSize(size = 50)
    private List<MembreEquipe> membres = new ArrayList<>();

    /** false = équipe dissoute (suppression logique). */
    @Column(nullable = false)
    private boolean actif = true;

    @Column(name = "cree_le", nullable = false)
    private Instant creeLe;

    @Version
    private long version;
}
