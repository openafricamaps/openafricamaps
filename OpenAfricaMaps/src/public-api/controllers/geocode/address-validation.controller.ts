import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { MAX_SEARCH_QUERY_LENGTH } from '../../../common/utils/sql-like.util';
import { AddressValidationService } from '../../addresses/address-validation.service';
import { API } from '../../api-catalog';
import { parseOptionalLatLng } from '../../coordinates';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { Feature } from '../../decorators/feature.decorator';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { RateLimitCost } from '../../decorators/rate-limit-cost.decorator';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';

@ApiTags(API.addressValidation)
@Controller('places/address-validation')
@PublicApiEndpoint()
@Feature('addressValidation')
@EndpointScope('geocode')
@RateLimitCost(5)
export class AddressValidationController {
  constructor(private readonly addresses: AddressValidationService) {}

  @Get()
  @ApiOperation({
    summary: 'Check a written address and propose a clean version',
    description:
      'Reads the pieces between commas from the widest to the most precise, landmarks included ("behind the big mosque"). `verdict`: `CONFIRMED` when every piece was found, `TO_CONFIRM` when one was corrected, ambiguous or missing, `NOT_FOUND`. Door numbers are kept but not checked: no map knows them.',
  })
  @ApiQuery({
    name: 'address',
    required: true,
    example: 'Rue 14, Badalabougou, Bamako',
  })
  @ApiQuery({ name: 'country', required: false, example: 'ml' })
  @ApiQuery({
    name: 'near',
    required: false,
    description: 'latitude,longitude — chooses between places of the same name',
  })
  async get(@Query() query: Record<string, string>) {
    const address = query.address?.trim();
    if (!address) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        '`address` is required.',
        'address',
      );
    }
    if (address.length > MAX_SEARCH_QUERY_LENGTH) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `\`address\` is limited to ${MAX_SEARCH_QUERY_LENGTH} characters.`,
        'address',
      );
    }
    return {
      data: await this.addresses.validate({
        address,
        countryCode: query.country,
        near: parseOptionalLatLng(query.near, 'near'),
      }),
    };
  }
}
