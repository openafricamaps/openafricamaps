import { Prisma } from '@prisma/client';

/**
 * The slice of Prisma the sync writers need. Accepting this interface rather
 * than `PrismaService` lets a writer run inside a transaction (`tx`) and be
 * tested with a fake.
 */
export interface SyncDb {
  $queryRaw<T = unknown>(
    query: TemplateStringsArray | Prisma.Sql,
    ...values: unknown[]
  ): Promise<T>;
  $executeRaw(
    query: TemplateStringsArray | Prisma.Sql,
    ...values: unknown[]
  ): Promise<number>;
}
