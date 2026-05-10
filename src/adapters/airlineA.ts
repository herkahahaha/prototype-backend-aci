import { nanoid } from 'nanoid';
import { fetchWithTimeout, CircuitBreakerState, AdapterError } from './base.js';
import type { FlightAdapter, AdapterResult } from './base.js';
import type { Flight, FlightSearchParams } from '../schema/canonical.js';
import { config } from '../config.js';

interface AirlineAFlight {
  id: string;
  flight_code: string;
  airline_code: string;
  airline_name: string;
  origin_code: string;
  origin_name: string;
  origin_city: string;
  origin_country: string;
  dest_code: string;
  dest_name: string;
  dest_city: string;
  dest_country: string;
  scheduled_departure: string;
  scheduled_arrival: string;
  duration_minutes: number;
  timezone: string;
}

interface AirlineAErrorResponse {
  error: string;
  code: number;
}

const airlineASourceConfig = config.sources.airlineA;
const circuitBreaker = new CircuitBreakerState(
  config.circuitBreaker.failureThreshold,
  config.circuitBreaker.resetTimeout,
  config.circuitBreaker.halfOpenAttempts
);

export class AirlineAAdapter implements FlightAdapter {
  readonly sourceName = 'airline_a';
  readonly enabled = airlineASourceConfig.enabled;

  async fetchFlights(params: FlightSearchParams): Promise<Flight[]> {
    if (!this.enabled) {
      return [];
    }

    if (!circuitBreaker.canAttempt()) {
      throw new AdapterError(
        'Circuit breaker is open',
        this.sourceName,
        503,
        true
      );
    }

    try {
      const queryParams = new URLSearchParams();
      if (params.origin) queryParams.set('origin', params.origin);
      if (params.destination) queryParams.set('destination', params.destination);
      if (params.date) queryParams.set('date', params.date);

      const url = `${airlineASourceConfig.baseUrl}/flights?${queryParams.toString()}`;
      const response = await fetchWithTimeout(url, {
        timeout: airlineASourceConfig.timeout,
        headers: {
          'Authorization': `Bearer ${process.env.AIRLINE_A_API_KEY}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({})) as AirlineAErrorResponse;
        circuitBreaker.recordFailure();
        throw new AdapterError(
          errorData.error || `HTTP ${response.status}`,
          this.sourceName,
          response.status,
          response.status >= 500
        );
      }

      const data = await response.json() as AirlineAFlight[];
      circuitBreaker.recordSuccess();
      return this.transformFlights(data);
    } catch (error) {
      if (error instanceof AdapterError) throw error;
      circuitBreaker.recordFailure();
      throw new AdapterError(
        error instanceof Error ? error.message : 'Unknown error',
        this.sourceName,
        undefined,
        true
      );
    }
  }

  async fetchAirlines(): Promise<{ code: string; name: string; country?: string }[]> {
    if (!this.enabled || !circuitBreaker.canAttempt()) {
      return [];
    }

    try {
      const url = `${airlineASourceConfig.baseUrl}/airlines`;
      const response = await fetchWithTimeout(url, {
        timeout: airlineASourceConfig.timeout,
        headers: {
          'Authorization': `Bearer ${process.env.AIRLINE_A_API_KEY}`,
        },
      });

      if (!response.ok) {
        circuitBreaker.recordFailure();
        return [];
      }

      const data = await response.json() as { airline_code: string; airline_name: string; country?: string }[];
      return data.map((airline) => ({
        code: airline.airline_code,
        name: airline.airline_name,
        country: airline.country,
      }));
    } catch {
      circuitBreaker.recordFailure();
      return [];
    }
  }

  async fetchAirports(): Promise<{ code: string; name: string; city: string; country: string }[]> {
    if (!this.enabled || !circuitBreaker.canAttempt()) {
      return [];
    }

    try {
      const url = `${airlineASourceConfig.baseUrl}/airports`;
      const response = await fetchWithTimeout(url, {
        timeout: airlineASourceConfig.timeout,
        headers: {
          'Authorization': `Bearer ${process.env.AIRLINE_A_API_KEY}`,
        },
      });

      if (!response.ok) {
        circuitBreaker.recordFailure();
        return [];
      }

      const data = await response.json() as { code: string; name: string; city: string; country: string }[];
      return data;
    } catch {
      circuitBreaker.recordFailure();
      return [];
    }
  }

  private transformFlights(rawFlights: AirlineAFlight[]): Flight[] {
    const now = new Date().toISOString();

    return rawFlights.map((flight) => ({
      id: `airline_a_${flight.id}`,
      flight_number: flight.flight_code,
      airline: {
        code: flight.airline_code,
        name: flight.airline_name,
      },
      origin: {
        code: flight.origin_code,
        name: flight.origin_name,
        city: flight.origin_city,
        country: flight.origin_country,
      },
      destination: {
        code: flight.dest_code,
        name: flight.dest_name,
        city: flight.dest_city,
        country: flight.dest_country,
      },
      schedule: {
        departure_time: flight.scheduled_departure,
        arrival_time: flight.scheduled_arrival,
        duration_minutes: flight.duration_minutes,
        timezone: flight.timezone,
      },
      metadata: {
        source: this.sourceName,
        source_flight_id: flight.id,
        last_synced: now,
      },
    }));
  }
}

export const airlineAAdapter = new AirlineAAdapter();
export { circuitBreaker as airlineACircuitBreaker };