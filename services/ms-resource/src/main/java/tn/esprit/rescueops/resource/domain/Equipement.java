package tn.esprit.rescueops.resource.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

/** Matériel médical, en stock (sans ambulance) ou embarqué. */
@Entity
@Table(name = "equipement")
@Getter
@Setter
public class Equipement {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 100)
    private String nom;

    @Column(name = "numero_serie", nullable = false, length = 60)
    private String numeroSerie;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TypeEquipement type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EtatEquipement etat;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ambulance_id")
    private Ambulance ambulance;

    @Version
    private long version;
}
