import pRetry from 'p-retry';
import { cacheService } from './cacheService.js';
import { getEnabledAdapters } from '../adapters/index.js';
import { AdapterError } from '../adapters/base.js';
import type { Flight, FlightSearchParams } from '../schema/canonical.js';
import { config } from '../config.js';

interface FlightSearchResult {
  flights: Flight[];
  total: number;
  sources: string[];
  errors: string[];
}

export class FlightService {
  private retryAttempts: number;

  constructor() {
    this.retryAttempts = 3;
  }

  async searchFlights(params: FlightSearchParams): Promise<FlightSearchResult> {
    const cacheKey = cacheService.generateFlightCacheKey(
      params.origin,
      params.destination,
      params.date
    );

    const cachedResult = await cacheService.get<FlightSearchResult>(cacheKey);
    if (cachedResult) {
      return this.applyPagination(cachedResult, params);
    }

    const allFlights: Flight[] = [];
    const errors: string[] = [];
    const enabledAdapters = getEnabledAdapters();

    const adapterResults = await Promise.allSettled(
      enabledAdapters.map((adapter) =>
        pRetry(
          () => adapter.fetchFlights(params),
          {
            retries: this.retryAttempts,
            onFailedAttempt: (error) => {
              console.warn(
                `Adapter ${adapter.sourceName} attempt failed:`,
                error.message
              );
            },
          }
        )
      )
    );

    for (let i = 0; i < adapterResults.length; i++) {
      const result = adapterResults[i];
      const adapter = enabledAdapters[i];

      if (result.status === 'fulfilled') {
        allFlights.push(...result.value);
      } else {
        const error = result.reason as Error;
        const isAdapterError = error instanceof AdapterError;
        errors.push(
          `${adapter.sourceName}: ${isAdapterError ? error.message : 'Unknown error'}`
        );
        console.error(`Adapter ${adapter.sourceName} failed:`, error.message);
      }
    }

    const deduplicatedFlights = this.deduplicateFlights(allFlights);
    const sortedFlights = this.sortFlights(deduplicatedFlights);

    const searchResult: FlightSearchResult = {
      flights: sortedFlights,
      total: sortedFlights.length,
      sources: enabledAdapters
        .filter((a) => !errors.some((e) => e.startsWith(a.sourceName)))
        .map((a) => a.sourceName),
      errors,
    };

    const ttl = config.cache.flightTTL;
    await cacheService.set(cacheKey, searchResult, ttl);

    return this.applyPagination(searchResult, params);
  }

  async getFlightById(flightId: string): Promise<Flight | null> {
    const cacheKey = `flight:${flightId}`;
    const cachedFlight = await cacheService.get<Flight>(cacheKey);

    if (cachedFlight) {
      return cachedFlight;
    }

    const enabledAdapters = getEnabledAdapters();

    for (const adapter of enabledAdapters) {
      try {
        const flights = await pRetry(
          () => adapter.fetchFlights({}),
          { retries: this.retryAttempts }
        );

        const flight = flights.find((f) => f.id === flightId);
        if (flight) {
          await cacheService.set(cacheKey, flight, config.cache.flightTTL);
          return flight;
        }
      } catch (error) {
        console.error(`Failed to fetch from ${adapter.sourceName}:`, error);
      }
    }

    return null;
  }

  async getAirlines(): Promise<{ code: string; name: string; country?: string }[]> {
    const cacheKey = cacheService.generateAirlineCacheKey();
    const cachedAirlines = await cacheService.get<{ code: string; name: string; country?: string }[]>(cacheKey);

    if (cachedAirlines) {
      return cachedAirlines;
    }

    const enabledAdapters = getEnabledAdapters();
    const allAirlines: { code: string; name: string; country?: string }[] = [];
    const airlineCodes = new Set<string>();

    for (const adapter of enabledAdapters) {
      try {
        const airlines = await adapter.fetchAirlines();
        for (const airline of airlines) {
          if (!airlineCodes.has(airline.code)) {
            airlineCodes.add(airline.code);
            allAirlines.push(airline);
          }
        }
      } catch (error) {
        console.error(`Failed to fetch airlines from ${adapter.sourceName}:`, error);
      }
    }

    allAirlines.sort((a, b) => a.name.localeCompare(b.name));
    await cacheService.set(cacheKey, allAirlines, config.cache.airlineTTL);

    return allAirlines;
  }

  async getAirports(): Promise<{ code: string; name: string; city: string; country: string }[]> {
    const cacheKey = cacheService.generateAirportCacheKey();
    const cachedAirports = await cacheService.get<{ code: string; name: string; city: string; country: string }[]>(cacheKey);

    if (cachedAirports) {
      return cachedAirports;
    }

    const enabledAdapters = getEnabledAdapters();
    const allAirports: { code: string; name: string; city: string; country: string }[] = [];
    const airportCodes = new Set<string>();

    for (const adapter of enabledAdapters) {
      try {
        const airports = await adapter.fetchAirports();
        for (const airport of airports) {
          if (!airportCodes.has(airport.code)) {
            airportCodes.add(airport.code);
            allAirports.push(airport);
          }
        }
      } catch (error) {
        console.error(`Failed to fetch airports from ${adapter.sourceName}:`, error);
      }
    }

    allAirports.sort((a, b) => a.city.localeCompare(b.city));
    await cacheService.set(cacheKey, allAirports, config.cache.airportTTL);

    return allAirports;
  }

  private deduplicateFlights(flights: Flight[]): Flight[] {
    const seen = new Map<string, Flight>();

    for (const flight of flights) {
      const key = `${flight.flight_number}:${flight.origin.code}:${flight.destination.code}:${flight.schedule.departure_time}`;

      if (!seen.has(key)) {
        seen.set(key, flight);
      } else {
        const existing = seen.get(key)!;
        if (new Date(flight.metadata.last_synced) > new Date(existing.metadata.last_synced)) {
          seen.set(key, flight);
        }
      }
    }

    return Array.from(seen.values());
  }

  private sortFlights(flights: Flight[]): Flight[] {
    return [...flights].sort((a, b) => {
      const aTime = new Date(a.schedule.departure_time).getTime();
      const bTime = new Date(b.schedule.departure_time).getTime();
      return aTime - bTime;
    });
  }

  private applyPagination(result: FlightSearchResult, params: FlightSearchParams): FlightSearchResult {
    const start = params.offset;
    const end = start + params.limit;

    return {
      flights: result.flights.slice(start, end),
      total: result.total,
      limit: params.limit,
      offset: params.offset,
      sources: result.sources,
      errors: result.errors,
    };
  }
}

export const flightService = new FlightService();