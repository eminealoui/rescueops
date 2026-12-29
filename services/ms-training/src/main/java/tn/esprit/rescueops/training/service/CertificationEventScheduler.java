package tn.esprit.rescueops.training.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class CertificationEventScheduler {

    private static final Logger log = LoggerFactory.getLogger(CertificationEventScheduler.class);

    private final CertificationExpirationOutboxService expirations;
    private final CertificationEventPublisher publisher;

    public CertificationEventScheduler(CertificationExpirationOutboxService expirations,
                                       CertificationEventPublisher publisher) {
        this.expirations = expirations;
        this.publisher = publisher;
    }

    @Scheduled(fixedDelayString = "${rescueops.training.events.poll-interval-ms:60000}")
    public void traiterOutbox() {
        try {
            expirations.programmerEvenementsExpiration();
            publisher.publierEnAttente();
        } catch (RuntimeException failure) {
            log.error("Échec du traitement de l'outbox des certifications; les événements restent à traiter.", failure);
        }
    }
}
