package tn.esprit.rescueops.training.domain;

import jakarta.persistence.JoinColumn;
import jakarta.persistence.FetchType;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "formation")
@Getter
@Setter
public class Formation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // Nullable for compatibility with rows created by the already-applied V2 migration.
    @Column(name = "titre", length = 255)
    private String titre;

    @Column(name = "prerequis", nullable = false, length = 500)
    private String prerequis;

    @Column(name = "scenario_simulation", columnDefinition = "TEXT")
    private String scenarioSimulation;

    @Column(name = "niveau_simulation")
    private Integer niveauSimulation;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private StatutFormation statut;

    @Column(name = "cree_par", nullable = false, length = 36)
    private String creePar;

    @Column(name = "cree_le", nullable = false)
    private Instant creeLe;

    @Version
    private long version;

    /** Formation dont une certification valide est exigée à l'inscription; null = prérequis descriptif seul. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "prerequis_formation_id")
    private Formation prerequisFormation;

    /** Publier rend la formation visible comme formation publiée. */
    public void publier() {
        statut = StatutFormation.PUBLIEE;
    }

    /** Archiver retire la formation du catalogue sans supprimer son historique. */
    public void archiver() {
        statut = StatutFormation.ARCHIVEE;
    }
}
