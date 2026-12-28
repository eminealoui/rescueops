package tn.esprit.rescueops.training.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Entity
@Table(name = "simulation_action")
@Getter
@Setter
public class ActionSimulation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "situation_id", nullable = false, updatable = false)
    private SituationSimulation situation;

    @Column(name = "ordre", nullable = false)
    private int ordre;

    @Column(name = "libelle", nullable = false, length = 500)
    private String libelle;

    @Column(name = "feedback", nullable = false, length = 1000)
    private String feedback;

    @Column(name = "points", nullable = false)
    private int points;

    @Enumerated(EnumType.STRING)
    @Column(name = "transition_type", nullable = false, length = 20)
    private TypeTransitionSimulation transitionType = TypeTransitionSimulation.SUIVANTE;

    @Column(name = "situation_cible_ordre")
    private Integer situationCibleOrdre;
}
