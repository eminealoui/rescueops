/**
 * Configuration de ms-notification, lue dans les variables d'environnement
 * (docker-compose.yml). Les valeurs par défaut permettent de lancer le service
 * en local avec le socle (docker-compose.infra.yml).
 */
export const config = {
  port: Number(process.env.SERVER_PORT ?? 8088),
  mongoUri: process.env.MONGO_URI ?? 'mongodb://localhost:27017/notification_db',
  rabbitUri:
    process.env.RABBITMQ_URI ??
    `amqp://${process.env.RABBITMQ_USER ?? 'guest'}:${process.env.RABBITMQ_PASSWORD ?? 'guest'}@${process.env.RABBITMQ_HOST ?? 'localhost'}:5672`,
  eurekaUrl: process.env.EUREKA_URL ?? 'http://localhost:8761/eureka/',
  eurekaActif: (process.env.EUREKA_ENABLED ?? 'true') === 'true',
  /** Émetteur des jetons : toujours l'URL publique de Keycloak, même dans Docker (comme les services Java). */
  keycloakIssuer: process.env.KEYCLOAK_ISSUER ?? 'http://localhost:8180/realms/rescueops',
  keycloakJwks: process.env.KEYCLOAK_JWKS ?? 'http://localhost:8180/realms/rescueops/protocol/openid-connect/certs',
};

/** Exchange partagé RescueOps (déclaré par rabbitmq-init) et file propre à ce service. */
export const MESSAGERIE = {
  exchange: 'rescueops.events',
  dlx: 'rescueops.events.dlx',
  file: 'ms-notification.journal',
  fileEchecs: 'ms-notification.journal.dlq',
  /** « # » : toutes les clés de routage. Le journal écoute tout, sans rien changer chez les émetteurs. */
  cleEcoute: '#',
};
