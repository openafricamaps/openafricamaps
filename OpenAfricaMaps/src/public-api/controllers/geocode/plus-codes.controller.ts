import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { API } from '../../api-catalog';
import { parseLatLng, parseOptionalLatLng } from '../../coordinates';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import {
  decodePlusCode,
  encodePlusCode,
  isFullPlusCode,
  isShortPlusCode,
  recoverNearestPlusCode,
  townPlusCode,
} from '../../geocoding/plus-code';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';

@ApiTags(API.geocoding)
@Controller('places/plus-codes')
@PublicApiEndpoint()
@EndpointScope('geocode')
export class PlusCodesController {
  @Get()
  @ApiOperation({
    summary: 'Turn a position into a Plus Code, or a Plus Code into a position',
    description:
      'An address for places that have none: a code marks a square of 14 m, or 3 m with `length=11`. Send `at` or `code`. With `near`, the answer also has the short code to use around that point, and a short code can be read. Works everywhere, even outside the installed countries.',
  })
  @ApiQuery({
    name: 'at',
    required: false,
    example: '12.6392,-8.0028',
    description: 'latitude,longitude to turn into a code',
  })
  @ApiQuery({
    name: 'code',
    required: false,
    description: 'Code to locate, e.g. 7C4HJXQW+MV or JXQW+MV with `near`',
  })
  @ApiQuery({
    name: 'near',
    required: false,
    description: 'Reference point of the short code, e.g. the town centre',
  })
  @ApiQuery({
    name: 'length',
    required: false,
    enum: [10, 11],
    description: 'Digits of the code made from `at` (default 10)',
  })
  get(@Query() query: Record<string, string>) {
    if (Boolean(query.at) === Boolean(query.code)) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        'Send either `at` or `code`.',
        'at',
      );
    }
    const near = parseOptionalLatLng(query.near, 'near');
    const code = query.at
      ? encode(query.at, query.length)
      : fullCode(query.code, near);
    const area = decodePlusCode(code);

    return {
      data: {
        code,
        shortCode: near
          ? townPlusCode(code, near.latitude, near.longitude)
          : null,
        location: { latitude: area.latitude, longitude: area.longitude },
        /** west, south, east, north */
        bbox: [area.west, area.south, area.east, area.north],
      },
    };
  }
}

function encode(at: string, length = '10'): string {
  if (length !== '10' && length !== '11') {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      '`length` must be 10 or 11.',
      'length',
    );
  }
  const { latitude, longitude } = parseLatLng(at, 'at');
  return encodePlusCode(latitude, longitude, Number(length));
}

function fullCode(
  raw: string,
  near: ReturnType<typeof parseOptionalLatLng>,
): string {
  // `+` arrives as a space when the caller forgot to encode it.
  const code = raw.trim().replace(/\s+/, '+').toUpperCase();
  if (isFullPlusCode(code)) return code;
  if (!isShortPlusCode(code)) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `"${raw}" is not a Plus Code.`,
      'code',
    );
  }
  if (!near) {
    throw PublicApiError.badRequest(
      PublicErrorCode.MISSING_PARAMETER,
      'A short code needs `near`, the point it is read from.',
      'near',
    );
  }
  return recoverNearestPlusCode(code, near.latitude, near.longitude);
}
