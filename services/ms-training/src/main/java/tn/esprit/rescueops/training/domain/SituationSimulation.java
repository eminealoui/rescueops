package tn.esprit.rescueops.training.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "simulation_situation")
@Getter
@Setter
public class SituationSimulation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "scenario_revision_id", nullable = false, updatable = false)
    private ScenarioSimulation scenario;

    @Column(name = "ordre", nullable = false)
    private int ordre;

    @Column(name = "titre", nullable = false, length = 150)
    private String titre;

    @Column(name = "consigne", nullable = false, length = 2000)
    private String consigne;

    @Column(name = "points_max", nullable = false)
    private int pointsMax;

    @OneToMany(mappedBy = "situation", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("ordre ASC")
    private List<ActionSimulation> actions = new ArrayList<>();
}
