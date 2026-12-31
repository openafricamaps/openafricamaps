import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { errorDocsUrl, PublicExceptionFilter } from './public-exception.filter';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { Response } from 'express';

describe('PublicExceptionFilter', () => {
  let filter: PublicExceptionFilter;

  beforeEach(() => {
    filter = new PublicExceptionFilter();
  });

  function createHost(req: unknown, res: unknown): ArgumentsHost {
    return {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
      }),
    } as unknown as ArgumentsHost;
  }

  it('renvoie du JSON standard pour les requêtes d’API ordinaires', () => {
    const status = jest.fn().mockReturnThis();
    const json = jest.fn();
    const setHeader = jest.fn();
    const res = {
      status,
      json,
      setHeader,
    } as unknown as Response;

    const req = {
      path: '/v1/places',
      requestId: 'req_test_1',
    };

    const host = createHost(req, res);
    const error = PublicApiError.notFound('Lieu non trouvé');

    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(json).toHaveBeenCalledWith({
      error: {
        code: PublicErrorCode.RESOURCE_NOT_FOUND,
        message: 'Lieu non trouvé',
        docs: errorDocsUrl(PublicErrorCode.RESOURCE_NOT_FOUND),
        requestId: 'req_test_1',
      },
    });
  });
});
