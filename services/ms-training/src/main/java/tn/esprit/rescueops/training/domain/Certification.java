package tn.esprit.rescueops.training.domain;

import org.hibernate.generator.EventType;
import org.hibernate.annotations.Generated;
import java.util.Locale;
import java.time.ZoneOffset;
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

    @Column(name = "revoquee_le")
    private Instant revoqueeLe;

    @Column(name = "motif_revocation", length = 500)
    private String motifRevocation;

    /** Attribué par MySQL à l'insertion. */
    @Generated(event = EventType.INSERT)
    @Column(name = "numero_sequence", nullable = false, insertable = false, updatable = false)
    private Long numeroSequence;

    @Version
    private long version;

    public boolean estValideAu(LocalDate dateUtc) {
        return revoqueeLe == null && !valideJusquAu.isBefore(dateUtc);
    }

    /** Numéro lisible et stable, par exemple CERT-2026-00042. */
    public String numero() {
        return numeroSequence == null ? null : String.format(Locale.ROOT, "CERT-%d-%05d",
                dateDelivrance.atZone(ZoneOffset.UTC).getYear(), numeroSequence);
    }
}
