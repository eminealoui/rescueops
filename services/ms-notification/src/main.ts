import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { config } from './config';

async function demarrer() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  // Documentation OpenAPI : même adresse que springdoc (/v3/api-docs), reprise par le Swagger de la Gateway.
  const doc = new DocumentBuilder()
    .setTitle('ms-notification')
    .setDescription('Centre de notifications et journal d\'activité RescueOps (NestJS + MongoDB)')
    .setVersion('0.1.0')
    .addBearerAuth()
    // Adresse relative : depuis le Swagger de la Gateway, « Try it out » passe par la Gateway (et Keycloak).
    .addServer('/', 'Via la Gateway (même origine que Swagger)')
    .build();
  SwaggerModule.setup('swagger-ui', app, SwaggerModule.createDocument(app, doc), {
    jsonDocumentUrl: 'v3/api-docs',
  });

  await app.listen(config.port);
  new Logger('ms-notification').log(`Démarré sur le port ${config.port}`);
}

void demarrer();
