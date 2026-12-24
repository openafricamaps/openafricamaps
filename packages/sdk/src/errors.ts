export class OamApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly field?: string,
    public readonly requestId?: string,
    /** Page describing this error code. */
    public readonly docs?: string,
  ) {
    super(message);
    this.name = 'OamApiError';
  }
}
