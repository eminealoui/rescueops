import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { Evenement, EvenementDocument } from './evenement.schema';
import { EvenementLu, LIBELLES, sourceDe } from './lecture-evenement';

export interface FiltresJournal {
  type?: string;
  source?: string;
  page?: number;
  size?: number;
}

export interface EntreeJournal {
  eventId: string;
  eventType: string;
  libelle: string;
  source: string;
  occurredAt: Date;
  cles: Evenement['cles'];
  payload: Record<string, unknown>;
}

export interface PageJournal {
  content: EntreeJournal[];
  page: number;
  size: number;
  totalElements: number;
}

/** Enregistrement et lecture du journal d'activité (MongoDB). */
@Injectable()
export class JournalService {
  private readonly log = new Logger(JournalService.name);

  constructor(@InjectModel(Evenement.name) private readonly evenements: Model<EvenementDocument>) {}

  /**
   * Enregistre un événement. Idempotent : un même eventId reçu deux fois (rejeu RabbitMQ)
   * n'est stocké qu'une fois. Renvoie true si l'événement est nouveau.
   */
  async enregistrer(e: EvenementLu): Promise<boolean> {
    const res = await this.evenements.updateOne(
      { eventId: e.eventId },
      { $setOnInsert: { ...e, recuLe: new Date() } },
      { upsert: true },
    );
    const nouveau = res.upsertedCount > 0;
    if (nouveau) this.log.log(`Événement ${e.eventType} enregistré (${e.eventId})`);
    return nouveau;
  }

  /** Journal global, du plus récent au plus ancien, filtrable par type et par service émetteur. */
  async lister(f: FiltresJournal): Promise<PageJournal> {
    const page = Math.max(0, f.page ?? 0);
    const size = Math.min(100, Math.max(1, f.size ?? 20));
    const filtre: FilterQuery<EvenementDocument> = {};
    if (f.type) filtre.eventType = f.type;
    if (f.source) filtre.source = f.source;
    const [docs, total] = await Promise.all([
      this.evenements.find(filtre).sort({ occurredAt: -1 }).skip(page * size).limit(size).lean(),
      this.evenements.countDocuments(filtre),
    ]);
    return { content: docs.map(versEntree), page, size, totalElements: total };
  }

  /**
   * Chronologie d'un incident, de la plus ancienne étape à la plus récente :
   * événements portant l'incident, plus ceux de ses missions (transferts compris).
   */
  async chronologie(incidentId: string, missionIds: string[]): Promise<EntreeJournal[]> {
    const ou: FilterQuery<EvenementDocument>[] = [{ 'cles.incidentId': incidentId }];
    if (missionIds.length) ou.push({ 'cles.missionId': { $in: missionIds } });
    const docs = await this.evenements.find({ $or: ou }).sort({ occurredAt: 1 }).lean();
    return docs.map(versEntree);
  }

  /** Nombre d'événements par type : vue d'ensemble de l'activité de la plateforme. */
  async statistiques(): Promise<{ eventType: string; libelle: string; total: number }[]> {
    const res = await this.evenements.aggregate<{ _id: string; total: number }>([
      { $group: { _id: '$eventType', total: { $sum: 1 } } },
      { $sort: { total: -1 } },
    ]);
    return res.map((r) => ({ eventType: r._id, libelle: LIBELLES[r._id] ?? r._id, total: r.total }));
  }
}

function versEntree(d: Evenement): EntreeJournal {
  return {
    eventId: d.eventId,
    eventType: d.eventType,
    libelle: LIBELLES[d.eventType] ?? d.eventType,
    // Événements enregistrés avant qu'un préfixe soit connu : service déduit à la lecture.
    source: d.source === 'inconnue' ? sourceDe(d.eventType) : d.source,
    occurredAt: d.occurredAt,
    cles: d.cles ?? {},
    payload: d.payload ?? {},
  };
}
