import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** OpenAPI documentation served at `/v1/docs`. */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('OpenAfricaMaps API')
    .setDescription(
      'Self-hosted geospatial API built on OpenStreetMap: geocoding, places, ' +
        'routing (car, moto, tricycle, truck) and vector maps.\n\n' +
        'Map data © OpenStreetMap contributors, available under the ODbL.',
    )
    .setVersion(process.env.npm_package_version ?? '0.1.0')
    .setLicense('Apache-2.0', 'https://www.apache.org/licenses/LICENSE-2.0')
    .addApiKey(
      {
        type: 'http',
        scheme: 'bearer',
        description: 'API key, required only when OAM_API_KEYS is set.',
      },
      'ApiKey',
    )
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', description: 'OAM_ADMIN_TOKEN' },
      'bearer',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('v1/docs', app, document, {
    swaggerOptions: { persistAuthorization: true, docExpansion: 'none' },
    customSiteTitle: 'OpenAfricaMaps API',
  });
}
