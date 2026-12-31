import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { hasAdminToken } from './admin-token.guard';

/**
 * Limit by address, outside the public API. A request with the right admin
 * token has its own counter: people behind the same address (an office, a
 * proxy) could otherwise use up the limit and lock the administrators out. A
 * wrong token still counts for the address.
 */
@Injectable()
export class VisitorThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Request): Promise<string> {
    const address = await super.getTracker(req);
    return hasAdminToken(req) ? `admin:${address}` : address;
  }
}
