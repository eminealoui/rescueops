package tn.esprit.rescueops.resource.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tn.esprit.rescueops.resource.config.ResourceProperties;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.MotifIndisponibilite;
import tn.esprit.rescueops.resource.dto.MotifIndisponibilite.Code;

import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class CompatibiliteServiceTest {

    static final Instant T = Instant.parse("2027-01-01T10:00:00Z");

    final CompatibiliteService service = new CompatibiliteService(new ResourceProperties(Duration.ofHours(2)));
    final Ambulance ambulance = new Ambulance();
    final EquipeSecours equipe = new EquipeSecours();
    List<Equipement> materiel = List.of(equipement(TypeEquipement.DEFIBRILLATEUR, EtatEquipement.FONCTIONNEL),
            equipement(TypeEquipement.RESPIRATEUR, EtatEquipement.FONCTIONNEL));
    List<Maintenance> travaux = List.of();

    @BeforeEach
    void ambulanceDeReanimationComplete() {
        equipe.setNom("Alpha");
        equipe.setStatut(StatutEquipe.DISPONIBLE);
        equipe.setCompetences(EnumSet.of(Competence.REANIMATION));
        ambulance.setType(TypeAmbulance.REANIMATION);
        ambulance.setStatut(Disponibilite.DISPONIBLE);
        ambulance.setEquipe(equipe);
    }

    static Equipement equipement(TypeEquipement type, EtatEquipement etat) {
        Equipement e = new Equipement();
        e.setType(type);
        e.setEtat(etat);
        return e;
    }

    static Maintenance prevue(Instant date) {
        Maintenance m = new Maintenance();
        m.setStatut(StatutMaintenance.PLANIFIEE);
        m.setDatePrevue(date);
        return m;
    }

    List<Code> codes(boolean deGarde, boolean futur) {
        return service.evaluer(ambulance, materiel, travaux, deGarde, T, futur).stream().map(MotifIndisponibilite::code).toList();
    }

    @Test
    void complete() {
        assertThat(codes(true, false)).isEmpty();
    }

    @Test
    void sansEquipe() {
        ambulance.setEquipe(null);
        assertThat(codes(false, false)).containsExactly(Code.SANS_EQUIPE);
    }

    @Test
    void horsPlanningEtEnRepos() {
        equipe.setStatut(StatutEquipe.EN_REPOS);
        assertThat(codes(false, false)).containsExactly(Code.EQUIPE_INDISPONIBLE, Code.HORS_PLANNING);
    }

    @Test
    void competenceManquante() {
        equipe.setCompetences(EnumSet.of(Competence.PEDIATRIE));
        assertThat(codes(true, false)).containsExactly(Code.COMPETENCE_MANQUANTE);
    }

    @Test
    void unEquipementEnPanneNeComptePas() {
        materiel = List.of(equipement(TypeEquipement.DEFIBRILLATEUR, EtatEquipement.EN_PANNE),
                equipement(TypeEquipement.RESPIRATEUR, EtatEquipement.FONCTIONNEL));
        assertThat(codes(true, false)).containsExactly(Code.EQUIPEMENT_MANQUANT);
        assertThat(service.evaluer(ambulance, materiel, travaux, true, T, false).getFirst().message())
                .isEqualTo("Équipement fonctionnel manquant : défibrillateur");
    }

    @Test
    void unTransportNExigeNiMaterielNiCompetence() {
        ambulance.setType(TypeAmbulance.TRANSPORT);
        equipe.setCompetences(EnumSet.noneOf(Competence.class));
        materiel = List.of();
        assertThat(codes(true, false)).isEmpty();
    }

    @Test
    void maintenanceProcheOuEnRetardBloque_maintenanceLointaineNon() {
        travaux = List.of(prevue(T.plus(Duration.ofHours(2))));
        assertThat(codes(true, false)).containsExactly(Code.MAINTENANCE);
        travaux = List.of(prevue(T.minus(Duration.ofDays(3))));
        assertThat(codes(true, false)).containsExactly(Code.MAINTENANCE);
        travaux = List.of(prevue(T.plus(Duration.ofHours(3))));
        assertThat(codes(true, false)).isEmpty();
    }

    @Test
    void lEngagementActuelNeComptePasPourUneDateFuture() {
        ambulance.setStatut(Disponibilite.EN_MISSION);
        assertThat(codes(true, false)).containsExactly(Code.STATUT);
        assertThat(codes(true, true)).isEmpty();
    }
}
