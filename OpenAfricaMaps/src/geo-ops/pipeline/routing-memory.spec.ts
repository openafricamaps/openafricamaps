import { memoryWarning } from './routing-memory';

describe('Memory for the routes', () => {
  const mali = 174_213_908;

  it('says nothing when there is enough', () => {
    expect(memoryWarning(mali, 8e9)).toBeNull();
  });

  it('warns with both amounts when there is not', () => {
    const africa = memoryWarning(7.9e9, 8e9);
    expect(africa).toContain('need about 125.1 GB');
    expect(africa).toContain('7.5 GB are free');
  });
});
