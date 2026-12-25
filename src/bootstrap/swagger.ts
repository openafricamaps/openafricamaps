import type { INestApplication } from '@nestjs/common';
import { API_FAMILIES } from '../public-api/api-catalog';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Whether OpenAPI documentation should be mounted in the current environment. */
export function isSwaggerEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const explicit = env.OAM_SWAGGER_ENABLED?.trim().toLowerCase();
  if (explicit === 'true' || explicit === '1') return true;
  if (explicit === 'false' || explicit === '0') return false;
  return env.NODE_ENV?.trim().toLowerCase() !== 'production';
}

/** OpenAPI documentation served at `/v1/docs` (disabled by default in production). */
export function setupSwagger(app: INestApplication): boolean {
  if (!isSwaggerEnabled()) return false;

  const builder = new DocumentBuilder()
    .setTitle('OpenAfricaMaps API')
    .setDescription(
      'Self-hosted geospatial API built on OpenStreetMap: geocoding, places, ' +
        'routing (car, moto, tricycle, truck) and vector maps.\n\n' +
        'Map data © OpenStreetMap contributors, available under the ODbL.',
    )
    .setVersion(process.env.npm_package_version ?? '1.0.0-rc.1')
    .setLicense('Apache-2.0', 'https://www.apache.org/licenses/LICENSE-2.0')
    .addApiKey(
      {
        type: 'http',
        scheme: 'bearer',
        description:
          'API key, required as soon as one exists (OAM_API_KEYS or admin API) and always in production.',
      },
      'ApiKey',
    )
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', description: 'OAM_ADMIN_TOKEN' },
      'bearer',
    );
  for (const family of API_FAMILIES) {
    for (const { name, summary } of family.apis) {
      builder.addTag(name, `${family.name}. ${summary}.`);
    }
  }
  const config = builder.build();

  const document = SwaggerModule.createDocument(app, config);

  const isProd = process.env.NODE_ENV?.trim().toLowerCase() === 'production';
  const includeAdmin =
    process.env.OAM_SWAGGER_INCLUDE_ADMIN?.trim().toLowerCase() === 'true';
  if (isProd && !includeAdmin && document.paths) {
    for (const pathKey of Object.keys(document.paths)) {
      if (pathKey.startsWith('/v1/admin/') || pathKey.startsWith('/admin/')) {
        delete document.paths[pathKey];
      }
    }
  }

  SwaggerModule.setup('v1/docs', app, document, {
    swaggerOptions: { persistAuthorization: false, docExpansion: 'none' },
    customSiteTitle: 'OpenAfricaMaps API',
  });
  return true;
}
