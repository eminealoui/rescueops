package tn.esprit.rescueops.dispatch.client;

import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Ressources fictives du profil {@code demo} : permet de tester ms-dispatch seul, sans lancer ms-resource.
 * <p>
 * La réservation et la libération ne font rien : la disponibilité n'est pas suivie.
 */
@Component
@Primary
@Profile("demo")
public class DemoResourceClient implements ResourceClient {

    private static final List<ResourceDto> RESSOURCES = List.of(
            new ResourceDto("22222222-2222-4222-8222-222222222221", "Ambulance démo A", "AMBULANCE",
                    true, 36.8100, 10.1850, List.of("PREMIERS_SECOURS")),
            new ResourceDto("22222222-2222-4222-8222-222222222222", "Ambulance démo B", "AMBULANCE",
                    true, 36.8250, 10.1900, List.of("PREMIERS_SECOURS")),
            new ResourceDto("22222222-2222-4222-8222-222222222223", "Équipe démo C", "EQUIPE",
                    true, 36.8500, 10.2000, List.of("SAUVETAGE")),
            new ResourceDto("22222222-2222-4222-8222-222222222224", "Équipement démo D", "EQUIPEMENT",
                    true, 36.7500, 10.2200, List.of()));

    @Override
    public List<ResourceDto> getAvailableResources(String type) {
        return RESSOURCES.stream()
                .filter(r -> type == null || type.isBlank() || r.type().equalsIgnoreCase(type))
                .toList();
    }

    /** Pas de chef d'équipe en démo : l'affectation est confirmée, mais ms-intervention ne crée pas de mission. */
    @Override
    public ReservationDto reserverRessource(String id, ReservationRequete requete) {
        return new ReservationDto(id, null);
    }

    @Override
    public void libererRessource(String id) {
        // Aucun état à mettre à jour en démo.
    }
}
