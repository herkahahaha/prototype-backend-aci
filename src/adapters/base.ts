import type { Flight, FlightSearchParams } from '../schema/canonical.js';

export interface FlightAdapter {
  readonly sourceName: string;
  readonly enabled: boolean;
  fetchFlights(params: FlightSearchParams): Promise<Flight[]>;
  fetchAirlines(): Promise<{ code: string; name: string; country?: string }[]>;
  fetchAirports(): Promise<{ code: string; name: string; city: string; country: string }[]>;
}

export interface AdapterResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  source: string;
}

export class AdapterError extends Error {
  constructor(
    message: string,
    public readonly source: string,
    public readonly statusCode?: number,
    public readonly isRetryable: boolean = true
  ) {
    super(message);
    this.name = 'AdapterError';
  }
}

export class CircuitBreakerState {
  private failures = 0;
  private lastFailureTime = 0;
  private state: 'closed' | 'open' | 'half-open' = 'closed';

  constructor(
    private readonly failureThreshold: number,
    private readonly resetTimeout: number,
    private readonly halfOpenAttempts: number
  ) {}

  recordFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();

    if (this.failures >= this.failureThreshold) {
      this.state = 'open';
    }
  }

  recordSuccess(): void {
    this.failures = 0;
    this.state = 'closed';
  }

  canAttempt(): boolean {
    if (this.state === 'closed') return true;

    const timeSinceLastFailure = Date.now() - this.lastFailureTime;

    if (this.state === 'open' && timeSinceLastFailure >= this.resetTimeout) {
      this.state = 'half-open';
      return true;
    }

    if (this.state === 'half-open') {
      return this.failures < this.halfOpenAttempts;
    }

    return false;
  }

  getState(): string {
    return this.state;
  }

  reset(): void {
    this.failures = 0;
    this.state = 'closed';
  }
}

export async function fetchWithTimeout(
  url: string,
  options: RequestInit & { timeout?: number } = {}
): Promise<Response> {
  const { timeout = 5000, ...fetchOptions } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
    });
    return response;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`Request timeout after ${timeout}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}