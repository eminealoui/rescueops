package tn.esprit.rescueops.resource.web;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.resource.dto.RessourceDisponible;
import tn.esprit.rescueops.resource.dto.ReserverRequest;

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Étape 13 : 401, 403, 2xx, 400 et 404 sur les endpoints du module. */
class ResourceApiTest extends ApiTestBase {

    static final String ID = "3f2a0c1e-1111-4222-8333-944455556666";

    @ParameterizedTest
    @ValueSource(strings = {"ambulances", "equipes", "equipements", "maintenances", "disponibilites", "reservations", "available"})
    void sansToken401(String chemin) throws Exception {
        mvc.perform(get("/api/resources/" + chemin)).andExpect(status().isUnauthorized());
    }

    @ParameterizedTest
    @ValueSource(strings = {"ambulances", "equipes", "equipements", "maintenances", "disponibilites", "reservations", "available"})
    void lectureParCitoyen403EtParGestionnaire200(String chemin) throws Exception {
        mvc.perform(get("/api/resources/" + chemin).with(as("CITOYEN"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/resources/" + chemin).with(as("GESTIONNAIRE_RESSOURCES"))).andExpect(status().isOk());
    }

    /** Corps valide partout : le refus vient bien du rôle. L'opérateur consulte le parc mais ne l'administre pas. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            POST   | ambulances                 | {"immatriculation":"123 TU 4567"}                                                    | 201
            PUT    | ambulances/%s              | {"immatriculation":"123 TU 4567"}                                                    | 200
            DELETE | ambulances/%s              | {}                                                                                   | 204
            PUT    | ambulances/%s/equipe       | {"equipeId":null}                                                                    | 200
            POST   | equipes                    | {"nom":"Alpha"}                                                                      | 201
            PUT    | equipes/%s                 | {"nom":"Alpha"}                                                                      | 200
            PATCH  | equipes/%s/statut          | {"statut":"EN_REPOS"}                                                                | 200
            DELETE | equipes/%s                 | {}                                                                                   | 204
            POST   | equipes/%s/creneaux        | {"debut":"2027-01-01T08:00:00Z","fin":"2027-01-01T16:00:00Z"}                        | 201
            DELETE | equipes/creneaux/%s        | {}                                                                                   | 204
            POST   | equipements                | {"nom":"DAE","numeroSerie":"S1","type":"DEFIBRILLATEUR","etat":"FONCTIONNEL"}        | 201
            PUT    | equipements/%s             | {"nom":"DAE","numeroSerie":"S1","type":"DEFIBRILLATEUR","etat":"FONCTIONNEL"}        | 200
            DELETE | equipements/%s             | {}                                                                                   | 204
            POST   | maintenances               | {"ambulanceId":"3f2a0c1e-1111-4222-8333-944455556666","type":"PREVENTIVE","datePrevue":"2027-01-01T08:00:00Z"} | 201
            POST   | maintenances/%s/demarrer   | {}                                                                                   | 200
            POST   | maintenances/%s/terminer   | {}                                                                                   | 200
            POST   | maintenances/%s/annuler    | {}                                                                                   | 200
            """)
    void ecritureReserveeAuGestionnaire(String methode, String chemin, String corps, int attendu) throws Exception {
        String url = "/api/resources/" + chemin.replace("%s", ID);
        for (String role : List.of("OPERATEUR", "AMBULANCIER", "CITOYEN")) {
            mvc.perform(request(HttpMethod.valueOf(methode), url).with(as(role))
                            .contentType(MediaType.APPLICATION_JSON).content(corps))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCES_REFUSE"));
        }
        mvc.perform(request(HttpMethod.valueOf(methode), url).with(as("GESTIONNAIRE_RESSOURCES"))
                        .contentType(MediaType.APPLICATION_JSON).content(corps))
                .andExpect(status().is(attendu));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            ambulances   | {"immatriculation":""}                                                               | immatriculation
            ambulances   | {"immatriculation":"1 TU 2","latitude":95}                                           | latitude
            equipes      | {"nom":" "}                                                                          | nom
            equipes      | {"nom":"Alpha","membres":[{"nom":"","fonction":"MEDECIN"}]}                          | membres[0].nom
            equipements  | {"nom":"DAE","numeroSerie":"","type":"DEFIBRILLATEUR","etat":"FONCTIONNEL"}          | numeroSerie
            maintenances | {"type":"PREVENTIVE","datePrevue":"2027-01-01T08:00:00Z"}                            | ambulanceId
            """)
    void donneeInvalide400(String chemin, String corps, String champ) throws Exception {
        mvc.perform(post("/api/resources/" + chemin).with(as("ADMIN")).contentType(MediaType.APPLICATION_JSON).content(corps))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION"))
                .andExpect(jsonPath("$.errors[0].field").value(champ));
    }

    @Test
    void valeurDEnumInconnue400() throws Exception {
        mvc.perform(get("/api/resources/ambulances?statut=PERDUE").with(as("ADMIN"))).andExpect(status().isBadRequest());
    }

    @Test
    void ambulanceAbsente404() throws Exception {
        when(ambulances.trouver(any())).thenThrow(new NotFoundException("Ambulance introuvable."));
        mvc.perform(get("/api/resources/ambulances/" + ID).with(as("OPERATEUR"))).andExpect(status().isNotFound());
    }

    /** Contrat de ms-dispatch : POST /{id}/reserve SANS corps, avec le token de l'opérateur. */
    @Test
    void reservationSansCorpsParOperateur200() throws Exception {
        mvc.perform(post("/api/resources/" + ID + "/reserve").with(as("OPERATEUR"))).andExpect(status().isOk());
        verify(reservations).reserver(eq(UUID.fromString(ID)), isNull(), eq("u-OPERATEUR"));
        mvc.perform(post("/api/resources/" + ID + "/release").with(as("OPERATEUR"))).andExpect(status().isOk());
        verify(reservations).liberer(UUID.fromString(ID), "u-OPERATEUR");
    }

    @Test
    void cheminsDuDiagrammeEquivalents() throws Exception {
        mvc.perform(post("/api/resources/ambulances/" + ID + "/reserver").with(as("OPERATEUR"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"incidentId\":\"INC-1\"}"))
                .andExpect(status().isOk());
        verify(reservations).reserver(UUID.fromString(ID), new ReserverRequest(null, "INC-1"), "u-OPERATEUR");
        mvc.perform(get("/api/resources/ambulances/disponibles").with(as("OPERATEUR"))).andExpect(status().isOk());
        verify(disponibilites).disponibles(null);
    }

    @Test
    void reservationParAmbulancier403MaisDepartAutorise() throws Exception {
        mvc.perform(post("/api/resources/" + ID + "/reserve").with(as("AMBULANCIER"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/resources/ambulances/" + ID + "/depart").with(as("AMBULANCIER"))).andExpect(status().isNoContent());
        verify(reservations, never()).reserver(any(), any(), any());
    }

    @Test
    void reservationRefusee409Ou422() throws Exception {
        when(reservations.reserver(any(), any(), any()))
                .thenThrow(new ConflictException("AMBULANCE_INDISPONIBLE", "prise"))
                .thenThrow(new BusinessRuleException("AMBULANCE_INCOMPATIBLE", "sans équipe"));
        mvc.perform(post("/api/resources/" + ID + "/reserve").with(as("OPERATEUR")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("AMBULANCE_INDISPONIBLE"));
        mvc.perform(post("/api/resources/" + ID + "/reserve").with(as("OPERATEUR")))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.code").value("AMBULANCE_INCOMPATIBLE"));
    }

    /** Champs lus par ResourceClient.ResourceDto de ms-dispatch. */
    @Test
    void formatDesDisponibilitesPourDispatch() throws Exception {
        when(disponibilites.disponibles("AMBULANCE")).thenReturn(List.of(new RessourceDisponible(
                UUID.fromString(ID), "123 TU 4567", "AMBULANCE", true, 36.8, 10.18, List.of("REANIMATION"))));
        mvc.perform(get("/api/resources/available?type=AMBULANCE").with(as("OPERATEUR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(ID))
                .andExpect(jsonPath("$[0].nom").value("123 TU 4567"))
                .andExpect(jsonPath("$[0].type").value("AMBULANCE"))
                .andExpect(jsonPath("$[0].disponible").value(true))
                .andExpect(jsonPath("$[0].latitude").value(36.8))
                .andExpect(jsonPath("$[0].longitude").value(10.18))
                .andExpect(jsonPath("$[0].competences[0]").value("REANIMATION"));
    }

    @Test
    void leSuiviDUneReservationEstReserveAuxGestionnairesEtOperateurs() throws Exception {
        String url = "/api/resources/reservations/" + java.util.UUID.randomUUID() + "/suivi";
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
        mvc.perform(get(url).with(as("CITOYEN"))).andExpect(status().isForbidden());
        mvc.perform(get(url).with(as("OPERATEUR"))).andExpect(status().isOk());
    }
}
