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
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "certification")
@Getter
@Setter
public class Certification {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "evaluation_id", nullable = false, updatable = false)
    private Evaluation evaluation;

    @Column(name = "titulaire_user_id", nullable = false, length = 36, updatable = false)
    private String titulaireUserId;

    @Column(name = "date_delivrance", nullable = false, updatable = false)
    private Instant dateDelivrance;

    @Column(name = "valide_jusqu_au", nullable = false, updatable = false)
    private LocalDate valideJusquAu;

    @Version
    private long version;

    public boolean estValideAu(LocalDate dateUtc) {
        return !valideJusquAu.isBefore(dateUtc);
    }
}
