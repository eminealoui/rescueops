import { Counter, collectDefaultMetrics, Registry } from 'prom-client';

/**
 * Métriques Prometheus, à la même adresse que Spring (/actuator/prometheus) :
 * Prometheus découvre ms-notification dans Eureka et le surveille comme les services Java.
 */
export const registre = new Registry();
registre.setDefaultLabels({ application: 'ms-notification' });
collectDefaultMetrics({ register: registre });

/** Événements RabbitMQ reçus, par type et par résultat (enregistre, doublon, rejete). */
export const evenementsRecus = new Counter({
  name: 'rescueops_notification_evenements_total',
  help: 'Événements RabbitMQ reçus par ms-notification',
  labelNames: ['type', 'resultat'],
  registers: [registre],
});
