import { Injectable, Logger } from '@nestjs/common';
import { EurekaService } from '../decouverte/eureka.service';

interface Mission {
  id: string;
  incidentId: string | null;
}

/**
 * Appel synchrone vers ms-intervention, trouvé par Eureka (répartition entre ses instances),
 * pour connaître les missions d'un incident. Le jeton de l'utilisateur est relayé :
 * ms-intervention applique ses propres règles d'accès.
 * En cas d'indisponibilité, la chronologie reste affichée avec les seuls événements de l'incident (repli).
 */
@Injectable()
export class MissionsClient {
  private readonly log = new Logger(MissionsClient.name);
  private prochaine = 0;

  constructor(private readonly eureka: EurekaService) {}

  async missionsDeLIncident(incidentId: string, jeton: string): Promise<{ ids: string[]; disponible: boolean }> {
    const instances = this.eureka.instances('ms-intervention');
    if (!instances.length) return { ids: [], disponible: false };
    const cible = instances[this.prochaine++ % instances.length];
    try {
      const rep = await fetch(`http://${cible.hote}:${cible.port}/api/interventions/missions?page=0&size=200`, {
        headers: { Authorization: `Bearer ${jeton}` },
        signal: AbortSignal.timeout(3000),
      });
      if (!rep.ok) {
        this.log.warn(`ms-intervention a répondu ${rep.status} : chronologie sans les missions`);
        return { ids: [], disponible: false };
      }
      const corps = (await rep.json()) as { content?: Mission[] } | Mission[];
      const missions = Array.isArray(corps) ? corps : (corps.content ?? []);
      return { ids: missions.filter((m) => m.incidentId === incidentId).map((m) => m.id), disponible: true };
    } catch (err) {
      this.log.warn(`ms-intervention injoignable (${(err as Error).message}) : chronologie sans les missions`);
      return { ids: [], disponible: false };
    }
  }
}
