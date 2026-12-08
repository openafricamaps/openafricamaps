import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureCors } from './cors';

describe('configureCors', () => {
  const saved = process.env.CORS_ORIGIN;
  afterEach(() => {
    process.env.CORS_ORIGIN = saved;
  });

  function corsOptions(): { origin: unknown; credentials: boolean } {
    let options: { origin: unknown; credentials: boolean } | undefined;
    const enableCors = jest.fn(
      (value: { origin: unknown; credentials: boolean }) => {
        options = value;
      },
    );
    const app = { enableCors } as unknown as NestExpressApplication;
    configureCors(app);
    return options!;
  }

  it('is open to every origin by default, without credentials', () => {
    delete process.env.CORS_ORIGIN;
    const options = corsOptions();
    expect(options.origin).toBe(true);
    expect(options.credentials).toBe(false);
  });

  it('treats "*" as open', () => {
    process.env.CORS_ORIGIN = '*';
    expect(corsOptions().origin).toBe(true);
  });

  it('restricts to the origins listed in CORS_ORIGIN', () => {
    process.env.CORS_ORIGIN = 'https://a.example, https://b.example';
    expect(corsOptions().origin).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
  });
});
