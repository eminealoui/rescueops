import { Controller, Get, Param, ParseIntPipe, DefaultValuePipe, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public, Roles, Utilisateur } from '../securite/jwt.guard';
import { JournalService } from './journal.service';
import { MissionsClient } from './missions.client';

/** Rôles qui suivent l'activité de toute la plateforme. */
const SUPERVISION = ['OPERATEUR', 'COORDINATEUR_HOSPITALIER', 'ADMIN'];

@ApiTags('Journal d\'activité')
@ApiBearerAuth()
@Controller('api/notifications')
export class JournalController {
  constructor(
    private readonly journal: JournalService,
    private readonly missions: MissionsClient,
  ) {}

  @Get('ping')
  @Public()
  @ApiOperation({ summary: 'Vérifie que le service répond (sans authentification)' })
  ping() {
    return { service: 'ms-notification', technologie: 'NestJS + MongoDB', statut: 'OK' };
  }

  @Get()
  @Roles(...SUPERVISION)
  @ApiOperation({ summary: 'Journal global des événements, du plus récent au plus ancien' })
  @ApiQuery({ name: 'type', required: false, example: 'transfert.confirme' })
  @ApiQuery({ name: 'source', required: false, example: 'ms-hospital' })
  @ApiQuery({ name: 'page', required: false, example: 0 })
  @ApiQuery({ name: 'size', required: false, example: 20 })
  @ApiOkResponse({ description: 'Page d\'événements' })
  lister(
    @Query('type') type?: string,
    @Query('source') source?: string,
    @Query('page', new DefaultValuePipe(0), ParseIntPipe) page?: number,
    @Query('size', new DefaultValuePipe(20), ParseIntPipe) size?: number,
  ) {
    return this.journal.lister({ type, source, page, size });
  }

  @Get('statistiques')
  @Roles(...SUPERVISION)
  @ApiOperation({ summary: 'Nombre d\'événements reçus par type' })
  statistiques() {
    return this.journal.statistiques();
  }

  @Get('incidents/:incidentId/chronologie')
  @Roles(...SUPERVISION)
  @ApiOperation({
    summary: 'Chronologie complète d\'un incident',
    description:
      'Du signalement priorisé jusqu\'à la fin de mission : événements de l\'incident, de ses missions ' +
      '(trouvées auprès de ms-intervention via Eureka) et de ses transferts hospitaliers.',
  })
  async chronologie(@Param('incidentId') incidentId: string, @Req() req: { utilisateur: Utilisateur }) {
    const missions = await this.missions.missionsDeLIncident(incidentId, req.utilisateur.jeton);
    const etapes = await this.journal.chronologie(incidentId, missions.ids);
    return { incidentId, missionIds: missions.ids, missionsDisponibles: missions.disponible, etapes };
  }
}
