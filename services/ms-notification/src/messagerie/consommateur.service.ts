import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { config, MESSAGERIE } from '../config';
import { lireEvenement } from '../journal/lecture-evenement';
import { JournalService } from '../journal/journal.service';
import { evenementsRecus } from '../sante/metriques';

/**
 * Consommateur RabbitMQ : écoute TOUS les événements de l'exchange partagé « rescueops.events »
 * avec SA propre file (ms-notification.journal). Les services émetteurs ne sont pas modifiés :
 * RabbitMQ copie simplement chaque message dans cette file en plus des autres.
 * Un message illisible part dans la file d'échecs (DLQ), comme dans les services Java.
 */
@Injectable()
export class ConsommateurService implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger(ConsommateurService.name);
  private connexion?: amqp.ChannelModel;
  private arret = false;

  constructor(private readonly journal: JournalService) {}

  onModuleInit(): void {
    // Sans attendre : le service démarre même si RabbitMQ n'est pas encore prêt, puis se reconnecte.
    void this.connecter();
  }

  async onApplicationShutdown(): Promise<void> {
    this.arret = true;
    await this.connexion?.close().catch(() => undefined);
  }

  private async connecter(tentative = 1): Promise<void> {
    if (this.arret) return;
    try {
      const connexion = await amqp.connect(config.rabbitUri);
      this.connexion = connexion;
      connexion.on('close', () => {
        if (!this.arret) {
          this.log.warn('Connexion RabbitMQ perdue : reconnexion dans 5 s');
          setTimeout(() => void this.connecter(), 5000);
        }
      });
      connexion.on('error', (err) => this.log.warn(`RabbitMQ : ${err.message}`));

      const canal = await connexion.createChannel();
      await this.declarer(canal);
      await canal.prefetch(20);
      await canal.consume(MESSAGERIE.file, (msg) => void this.traiter(canal, msg));
      this.log.log(`À l'écoute de ${MESSAGERIE.exchange} (clé « ${MESSAGERIE.cleEcoute} ») sur ${MESSAGERIE.file}`);
    } catch (err) {
      const attente = Math.min(30, 2 * tentative);
      this.log.warn(`RabbitMQ indisponible (${(err as Error).message}) : nouvel essai dans ${attente} s`);
      setTimeout(() => void this.connecter(tentative + 1), attente * 1000);
    }
  }

  /** Déclarations idempotentes, mêmes paramètres que rabbitmq-init et les services Java. */
  private async declarer(canal: amqp.Channel): Promise<void> {
    await canal.assertExchange(MESSAGERIE.exchange, 'topic', { durable: true });
    await canal.assertExchange(MESSAGERIE.dlx, 'direct', { durable: true });
    await canal.assertQueue(MESSAGERIE.fileEchecs, { durable: true });
    await canal.bindQueue(MESSAGERIE.fileEchecs, MESSAGERIE.dlx, MESSAGERIE.fileEchecs);
    await canal.assertQueue(MESSAGERIE.file, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': MESSAGERIE.dlx,
        'x-dead-letter-routing-key': MESSAGERIE.fileEchecs,
      },
    });
    await canal.bindQueue(MESSAGERIE.file, MESSAGERIE.exchange, MESSAGERIE.cleEcoute);
  }

  private async traiter(canal: amqp.Channel, msg: amqp.ConsumeMessage | null): Promise<void> {
    if (!msg) return;
    try {
      const corps: unknown = JSON.parse(msg.content.toString('utf8'));
      const evenement = lireEvenement(corps, msg.fields.routingKey);
      if (!evenement) {
        this.log.warn(`Message ignoré (pas un événement RescueOps) : ${msg.fields.routingKey}`);
        evenementsRecus.inc({ type: msg.fields.routingKey, resultat: 'rejete' });
        canal.nack(msg, false, false);
        return;
      }
      const nouveau = await this.journal.enregistrer(evenement);
      evenementsRecus.inc({ type: evenement.eventType, resultat: nouveau ? 'enregistre' : 'doublon' });
      canal.ack(msg);
    } catch (err) {
      evenementsRecus.inc({ type: msg.fields.routingKey, resultat: 'rejete' });
      this.log.error(`Message ${msg.fields.routingKey} non traité : ${(err as Error).message}`);
      // Pas de remise en file : le message part dans la DLQ pour analyse.
      canal.nack(msg, false, false);
    }
  }
}
