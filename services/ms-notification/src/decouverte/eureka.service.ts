import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { Eureka } from 'eureka-js-client';
import { networkInterfaces } from 'node:os';
import { config } from '../config';

export interface Instance {
  hote: string;
  port: number;
}

/** Première adresse IPv4 du conteneur (comme prefer-ip-address: true côté Spring). */
function adresseIp(): string {
  for (const interfaces of Object.values(networkInterfaces())) {
    for (const i of interfaces ?? []) {
      if (i.family === 'IPv4' && !i.internal) return i.address;
    }
  }
  return '127.0.0.1';
}

/**
 * Inscription dans Eureka sous le nom « ms-notification » : la Gateway le trouve par lb://ms-notification,
 * exactement comme un service Spring. Le client sert aussi à trouver les autres services (ms-intervention).
 */
@Injectable()
export class EurekaService implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger(EurekaService.name);
  private client?: Eureka;

  onModuleInit(): void {
    if (!config.eurekaActif) {
      this.log.warn('Eureka désactivé (EUREKA_ENABLED=false)');
      return;
    }
    const ip = adresseIp();
    const base = `http://${ip}:${config.port}`;
    this.client = new Eureka({
      instance: {
        app: 'MS-NOTIFICATION',
        instanceId: `ms-notification:${ip}:${config.port}`,
        hostName: ip,
        ipAddr: ip,
        port: { $: config.port, '@enabled': true },
        vipAddress: 'ms-notification',
        statusPageUrl: `${base}/actuator/info`,
        healthCheckUrl: `${base}/actuator/health`,
        homePageUrl: `${base}/`,
        dataCenterInfo: { '@class': 'com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo', name: 'MyOwn' },
      },
      eureka: {
        serviceUrls: { default: [`${config.eurekaUrl.replace(/\/?$/, '/')}apps/`] },
        maxRetries: 1000,
        requestRetryDelay: 3000,
        registryFetchInterval: 15000,
      },
      logger: {
        debug: () => undefined,
        info: (m: string) => this.log.log(m),
        warn: (m: string) => this.log.warn(m),
        error: (m: string) => this.log.error(m),
      },
    });
    this.client.start((err?: Error) => {
      if (err) this.log.warn(`Inscription Eureka en attente : ${err.message}`);
      else this.log.log(`Inscrit dans Eureka (${ip}:${config.port})`);
    });
  }

  /** Désinscription à l'arrêt : la Gateway n'envoie plus de requêtes vers une instance arrêtée. */
  onApplicationShutdown(): Promise<void> {
    const client = this.client;
    if (!client) return Promise.resolve();
    return new Promise((fin) => {
      const garde = setTimeout(fin, 3000);
      client.stop(() => {
        clearTimeout(garde);
        this.log.log('Désinscrit d\'Eureka');
        fin();
      });
    });
  }

  /** Instances UP d'un service inscrit dans Eureka (ex. « ms-intervention »). */
  instances(service: string): Instance[] {
    const liste = this.client?.getInstancesByAppId(service.toUpperCase()) ?? [];
    return liste
      .filter((i) => i.status === 'UP')
      .map((i) => ({ hote: i.ipAddr, port: Number((i.port as { $: number }).$) }));
  }
}
