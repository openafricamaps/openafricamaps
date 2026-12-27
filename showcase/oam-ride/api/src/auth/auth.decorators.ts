import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Role } from '@contract';
import type { Request } from 'express';

export interface Identity {
  id: string;
  role: Role;
  name: string;
}

export type SignedRequest = Request & { user?: Identity };

export const PUBLIC = 'auth:public';
export const ROLES = 'auth:roles';

/** Route ouverte sans connexion. Toutes les autres la demandent. */
export const Public = () => SetMetadata(PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): Identity =>
    context.switchToHttp().getRequest<SignedRequest>().user as Identity,
);
