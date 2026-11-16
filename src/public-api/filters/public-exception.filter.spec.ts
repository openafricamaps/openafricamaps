import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { errorDocsUrl, PublicExceptionFilter } from './public-exception.filter';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { Response } from 'express';

describe('PublicExceptionFilter', () => {
  let filter: PublicExceptionFilter;

  beforeEach(() => {
    filter = new PublicExceptionFilter();
  });

  function createHost(req: any, res: any): ArgumentsHost {
    return {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
      }),
    } as unknown as ArgumentsHost;
  }

  it('renvoie du JSON standard pour les requêtes d’API ordinaires', () => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      setHeader: jest.fn(),
    } as unknown as Response;

    const req = {
      path: '/v1/places',
      requestId: 'req_test_1',
    };

    const host = createHost(req, res);
    const error = PublicApiError.notFound('Lieu non trouvé');

    filter.catch(error, host);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: PublicErrorCode.RESOURCE_NOT_FOUND,
        message: 'Lieu non trouvé',
        docs: errorDocsUrl(PublicErrorCode.RESOURCE_NOT_FOUND),
        requestId: 'req_test_1',
      },
    });
  });
});
