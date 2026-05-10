import { z } from 'zod';
import type { FlightSearchParams, Flight, Airline, Airport } from './canonical.js';

export function validateFlightSearchParams(data: unknown): FlightSearchParams {
  const FlightSearchParamsSchema = z.object({
    origin: z.string().length(3).optional(),
    destination: z.string().length(3).optional(),
    airline: z.string().length(2).optional(),
    date: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  });

  return FlightSearchParamsSchema.parse(data);
}

export function validateFlight(data: unknown): Flight {
  const FlightSchema = z.object({
    id: z.string(),
    flight_number: z.string(),
    airline: z.object({
      code: z.string().length(2),
      name: z.string(),
      country: z.string().optional(),
    }),
    origin: z.object({
      code: z.string().length(3),
      name: z.string(),
      city: z.string(),
      country: z.string(),
      timezone: z.string().optional(),
    }),
    destination: z.object({
      code: z.string().length(3),
      name: z.string(),
      city: z.string(),
      country: z.string(),
      timezone: z.string().optional(),
    }),
    schedule: z.object({
      departure_time: z.string(),
      arrival_time: z.string(),
      duration_minutes: z.number().int().positive(),
      timezone: z.string(),
    }),
    metadata: z.object({
      source: z.string(),
      source_flight_id: z.string(),
      last_synced: z.string(),
    }),
  });

  return FlightSchema.parse(data);
}

export function sanitizeString(input: string): string {
  return input.trim().toUpperCase();
}

export function parseDateParam(dateStr: string | undefined): Date | undefined {
  if (!dateStr) return undefined;
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return undefined;
  return date;
}