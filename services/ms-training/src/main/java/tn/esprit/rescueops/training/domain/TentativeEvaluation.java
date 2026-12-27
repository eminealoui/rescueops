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
@Table(name = "evaluation_attempt")
@Getter
@Setter
public class TentativeEvaluation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "evaluation_id", nullable = false, updatable = false)
    private Evaluation evaluation;

    @Column(name = "apprenant_user_id", nullable = false, length = 36, updatable = false)
    private String apprenantUserId;

    @Column(name = "score_sur_100", nullable = false, precision = 5, scale = 2, updatable = false)
    private BigDecimal scoreSur100;

    @Column(name = "reussie", nullable = false, updatable = false)
    private boolean reussie;

    @Column(name = "soumise_le", nullable = false, updatable = false)
    private Instant soumiseLe;

    @Version
    private long version;

    @OneToMany(mappedBy = "tentative", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ReponseTentative> reponses = new ArrayList<>();
}
