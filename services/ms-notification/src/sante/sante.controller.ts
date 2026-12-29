import { Controller, Get, Header, HttpCode, HttpException, HttpStatus } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiExcludeController } from '@nestjs/swagger';
import { Connection } from 'mongoose';
import { Public } from '../securite/jwt.guard';
import { registre } from './metriques';

/** Mêmes adresses que Spring Actuator : utilisées par Docker (healthcheck) et par Eureka. */
@ApiExcludeController()
@Controller('actuator')
export class SanteController {
  constructor(@InjectConnection() private readonly mongo: Connection) {}

  @Get('health')
  @Public()
  @HttpCode(200)
  sante() {
    const mongoOk = this.mongo.readyState === 1;
    const corps = { status: mongoOk ? 'UP' : 'DOWN', components: { mongo: { status: mongoOk ? 'UP' : 'DOWN' } } };
    if (!mongoOk) throw new HttpException(corps, HttpStatus.SERVICE_UNAVAILABLE);
    return corps;
  }

  @Get('prometheus')
  @Public()
  @Header('Content-Type', registre.contentType)
  metriques(): Promise<string> {
    return registre.metrics();
  }

  @Get('info')
  @Public()
  info() {
    return { app: 'ms-notification', module: 'Centre de notifications et journal d\'activité', technologie: 'NestJS + MongoDB' };
  }
}
