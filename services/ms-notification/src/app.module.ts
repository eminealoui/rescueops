import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { config } from './config';
import { EurekaService } from './decouverte/eureka.service';
import { Evenement, EvenementSchema } from './journal/evenement.schema';
import { JournalController } from './journal/journal.controller';
import { JournalService } from './journal/journal.service';
import { MissionsClient } from './journal/missions.client';
import { ConsommateurService } from './messagerie/consommateur.service';
import { SanteController } from './sante/sante.controller';
import { JwtGuard } from './securite/jwt.guard';

@Module({
  imports: [
    MongooseModule.forRoot(config.mongoUri, { serverSelectionTimeoutMS: 5000 }),
    MongooseModule.forFeature([{ name: Evenement.name, schema: EvenementSchema }]),
  ],
  controllers: [JournalController, SanteController],
  providers: [
    JournalService,
    ConsommateurService,
    EurekaService,
    MissionsClient,
    // Sécurité par défaut sur TOUTES les routes ; @Public() pour les exceptions.
    { provide: APP_GUARD, useClass: JwtGuard },
  ],
})
export class AppModule {}
