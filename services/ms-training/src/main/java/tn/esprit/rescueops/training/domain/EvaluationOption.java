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
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Entity
@Table(name = "evaluation_option", uniqueConstraints =
        @UniqueConstraint(name = "uk_evaluation_option_ordre", columnNames = {"question_id", "ordre"}))
@Getter
@Setter
public class EvaluationOption {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false, updatable = false)
    private EvaluationQuestion question;

    @Column(name = "texte", nullable = false, length = 500)
    private String texte;

    @Column(name = "correcte", nullable = false)
    private boolean correcte;

    @Column(name = "ordre", nullable = false)
    private int ordre;
}
