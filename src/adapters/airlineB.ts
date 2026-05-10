import { fetchWithTimeout, CircuitBreakerState, AdapterError } from './base.js';
import type { FlightAdapter } from './base.js';
import type { Flight, FlightSearchParams } from '../schema/canonical.js';
import { config } from '../config.js';

interface AirlineBFlightResponse {
  results: AirlineBFlight[];
}

interface AirlineBFlight {
  FlightId: string;
  FlightNumber: string;
  Airline: {
    IataCode: string;
    Name: string;
  };
  Departure: {
    Airport: {
      IataCode: string;
      Name: string;
      City: string;
      Country: string;
    };
    ScheduledTime: string;
    Terminal?: string;
  };
  Arrival: {
    Airport: {
      IataCode: string;
      Name: string;
      City: string;
      Country: string;
    };
    ScheduledTime: string;
    Terminal?: string;
  };
  Duration: number;
}

interface AirlineBError {
  message: string;
  status: number;
}

const airlineBSourceConfig = config.sources.airlineB;
const circuitBreaker = new CircuitBreakerState(
  config.circuitBreaker.failureThreshold,
  config.circuitBreaker.resetTimeout,
  config.circuitBreaker.halfOpenAttempts
);

export class AirlineBAdapter implements FlightAdapter {
  readonly sourceName = 'airline_b';
  readonly enabled = airlineBSourceConfig.enabled;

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
      if (params.origin) queryParams.set('dep', params.origin);
      if (params.destination) queryParams.set('arr', params.destination);
      if (params.date) queryParams.set('day', params.date);

      const url = `${airlineBSourceConfig.baseUrl}/api/v1/schedules?${queryParams.toString()}`;
      const response = await fetchWithTimeout(url, {
        timeout: airlineBSourceConfig.timeout,
        headers: {
          'X-API-Key': process.env.AIRLINE_B_API_KEY || '',
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({})) as AirlineBError;
        circuitBreaker.recordFailure();
        throw new AdapterError(
          errorData.message || `HTTP ${response.status}`,
          this.sourceName,
          response.status,
          response.status >= 500
        );
      }

      const data = await response.json() as AirlineBFlightResponse;
      circuitBreaker.recordSuccess();
      return this.transformFlights(data.results);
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
      const url = `${airlineBSourceConfig.baseUrl}/api/v1/airlines`;
      const response = await fetchWithTimeout(url, {
        timeout: airlineBSourceConfig.timeout,
        headers: {
          'X-API-Key': process.env.AIRLINE_B_API_KEY || '',
        },
      });

      if (!response.ok) {
        circuitBreaker.recordFailure();
        return [];
      }

      const data = await response.json() as { iata_code: string; name: string; country: string }[];
      return data.map((airline) => ({
        code: airline.iata_code,
        name: airline.name,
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
      const url = `${airlineBSourceConfig.baseUrl}/api/v1/airports`;
      const response = await fetchWithTimeout(url, {
        timeout: airlineBSourceConfig.timeout,
        headers: {
          'X-API-Key': process.env.AIRLINE_B_API_KEY || '',
        },
      });

      if (!response.ok) {
        circuitBreaker.recordFailure();
        return [];
      }

      const data = await response.json() as { iata_code: string; name: string; city: string; country: string }[];
      return data.map((airport) => ({
        code: airport.iata_code,
        name: airport.name,
        city: airport.city,
        country: airport.country,
      }));
    } catch {
      circuitBreaker.recordFailure();
      return [];
    }
  }

  private transformFlights(rawFlights: AirlineBFlight[]): Flight[] {
    const now = new Date().toISOString();

    return rawFlights.map((flight) => ({
      id: `airline_b_${flight.FlightId}`,
      flight_number: flight.FlightNumber,
      airline: {
        code: flight.Airline.IataCode,
        name: flight.Airline.Name,
      },
      origin: {
        code: flight.Departure.Airport.IataCode,
        name: flight.Departure.Airport.Name,
        city: flight.Departure.Airport.City,
        country: flight.Departure.Airport.Country,
      },
      destination: {
        code: flight.Arrival.Airport.IataCode,
        name: flight.Arrival.Airport.Name,
        city: flight.Arrival.Airport.City,
        country: flight.Arrival.Airport.Country,
      },
      schedule: {
        departure_time: flight.Departure.ScheduledTime,
        arrival_time: flight.Arrival.ScheduledTime,
        duration_minutes: flight.Duration,
        timezone: 'UTC',
      },
      metadata: {
        source: this.sourceName,
        source_flight_id: flight.FlightId,
        last_synced: now,
      },
    }));
  }
}

export const airlineBAdapter = new AirlineBAdapter();
export { circuitBreaker as airlineBCircuitBreaker };