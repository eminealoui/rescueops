import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

/**
 * Un événement métier reçu de RabbitMQ, stocké tel quel dans MongoDB.
 * Les événements n'ont pas tous la même forme (payload libre) : c'est ce qui rend MongoDB adapté.
 * Les identifiants utiles aux recherches sont recopiés dans « cles » et indexés.
 */
@Schema({ collection: 'evenements', versionKey: false })
export class Evenement {
  /** Identifiant unique de l'événement (RescueOpsEvent.eventId) : garantit l'idempotence. */
  @Prop({ required: true, unique: true })
  eventId!: string;

  /** Clé de routage, par exemple « transfert.confirme ». */
  @Prop({ required: true, index: true })
  eventType!: string;

  /** Microservice émetteur, déduit du type d'événement. */
  @Prop({ required: true, index: true })
  source!: string;

  @Prop()
  version?: number;

  /** Date de l'événement chez l'émetteur (ou date de réception si absente). */
  @Prop({ required: true, index: true })
  occurredAt!: Date;

  @Prop({ required: true })
  recuLe!: Date;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  payload!: Record<string, unknown>;

  @Prop({
    type: {
      incidentId: { type: String, index: true },
      missionId: { type: String, index: true },
      transfertId: { type: String, index: true },
      affectationId: String,
      ambulanceId: String,
    },
    _id: false,
    default: {},
  })
  cles!: Cles;
}

export interface Cles {
  incidentId?: string;
  missionId?: string;
  transfertId?: string;
  affectationId?: string;
  ambulanceId?: string;
}

export type EvenementDocument = HydratedDocument<Evenement>;
export const EvenementSchema = SchemaFactory.createForClass(Evenement);
