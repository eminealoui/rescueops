package tn.esprit.rescueops.training.domain;

import jakarta.persistence.CascadeType;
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
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "simulation_execution")
@Getter
@Setter
public class ExecutionSimulation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "scenario_revision_id", nullable = false, updatable = false)
    private ScenarioSimulation scenario;

    @Column(name = "apprenant_user_id", nullable = false, length = 36, updatable = false)
    private String apprenantUserId;

    @Enumerated(EnumType.STRING)
    @Column(name = "statut", nullable = false, length = 20)
    private StatutExecutionSimulation statut;

    @Column(name = "score_sur_100", precision = 5, scale = 2)
    private BigDecimal scoreSur100;

    @Column(name = "commencee_le", nullable = false, updatable = false)
    private Instant commenceeLe;

    @Column(name = "terminee_le")
    private Instant termineeLe;

    @Version
    private long version;

    @OneToMany(mappedBy = "execution", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("ordre ASC")
    private List<ReponseSimulation> reponses = new ArrayList<>();
}
