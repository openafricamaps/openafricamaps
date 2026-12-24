import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { parseBbox, parseLatLng, type BoundingBox } from '../../coordinates';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import {
  BUILDING_SEARCH_METERS,
  buildingAttribution,
} from '../../geo/buildings.query';
import { normalizeLimit } from '../../pagination';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { PublicGeoService } from '../../public-geo.service';

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;
/** About 5 km: a town centre can hold 50,000 buildings. */
const MAX_BOX_DEGREES = 0.05;

/**
 * Building footprints, for the countries whose operator imported them
 * (`oam import-buildings`). Elsewhere the answer is an empty list.
 */
@ApiTags('Public · Geography')
@Controller('buildings')
@PublicApiEndpoint()
@EndpointScope('geocode')
export class BuildingsController {
  constructor(private readonly geo: PublicGeoService) {}

  @Get()
  @ApiOperation({
    summary: 'Building footprints at a point or in a box',
    description: `Give either \`at\` (the building at this point, or the nearest one within ${BUILDING_SEARCH_METERS} m) or \`bbox\` (at most ${MAX_BOX_DEGREES}° per side, paginated). Empty where no buildings were imported.`,
  })
  @ApiQuery({ name: 'at', required: false, example: '12.6392,-8.0028' })
  @ApiQuery({
    name: 'bbox',
    required: false,
    example: '-8.005,12.637,-8.000,12.641',
    description: 'west,south,east,north',
  })
  @ApiQuery({ name: 'limit', required: false, example: DEFAULT_LIMIT })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description: '`meta.nextCursor` of the previous page',
  })
  async list(@Query() query: Record<string, string>) {
    if (Boolean(query.at) === Boolean(query.bbox)) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        'Provide either `at` or `bbox`, not both.',
        'at',
      );
    }

    if (query.at) {
      const building = await this.geo.buildingAt(parseLatLng(query.at, 'at'));
      const data = building ? [building] : [];
      return {
        data,
        meta: { count: data.length },
        attribution: buildingAttribution(data),
      };
    }

    const limit = normalizeLimit(query.limit, DEFAULT_LIMIT, MAX_LIMIT);
    const page = await this.geo.buildingsInBox(smallBox(query.bbox), {
      limit,
      cursor: query.cursor,
    });
    return {
      data: page.buildings,
      meta: {
        count: page.buildings.length,
        limit,
        nextCursor: page.nextCursor,
      },
      attribution: buildingAttribution(page.buildings),
    };
  }
}

function smallBox(raw: string): BoundingBox {
  const bbox = parseBbox(raw)!;
  // Tolerates the rounding of a box of exactly the maximum size.
  const max = MAX_BOX_DEGREES + 1e-9;
  if (bbox.east - bbox.west > max || bbox.north - bbox.south > max) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `\`bbox\` is limited to ${MAX_BOX_DEGREES}° per side.`,
      'bbox',
    );
  }
  return bbox;
}
