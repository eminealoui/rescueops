package tn.esprit.rescueops.training.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "simulation_reponse")
@Getter
@Setter
public class ReponseSimulation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "execution_id", nullable = false, updatable = false)
    private ExecutionSimulation execution;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "situation_id", nullable = false, updatable = false)
    private SituationSimulation situation;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "action_id", nullable = false, updatable = false)
    private ActionSimulation action;

    @Column(name = "scenario_revision_id", nullable = false, updatable = false)
    private UUID scenarioRevisionId;

    @Column(name = "ordre", nullable = false, updatable = false)
    private int ordre;

    @Column(name = "points_obtenus", nullable = false, updatable = false)
    private int pointsObtenus;

    @Column(name = "repondue_le", nullable = false, updatable = false)
    private Instant repondueLe;
}
