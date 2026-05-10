import { z } from 'zod';

export const AirportSchema = z.object({
  code: z.string().length(3),
  name: z.string(),
  city: z.string(),
  country: z.string(),
  timezone: z.string().optional(),
});

export const AirlineSchema = z.object({
  code: z.string().length(2),
  name: z.string(),
  country: z.string().optional(),
});

export const FlightScheduleSchema = z.object({
  departure_time: z.string().datetime(),
  arrival_time: z.string().datetime(),
  duration_minutes: z.number().int().positive(),
  timezone: z.string(),
});

export const FlightMetadataSchema = z.object({
  source: z.string(),
  source_flight_id: z.string(),
  last_synced: z.string().datetime(),
});

export const FlightSchema = z.object({
  id: z.string(),
  flight_number: z.string(),
  airline: AirlineSchema,
  origin: AirportSchema,
  destination: AirportSchema,
  schedule: FlightScheduleSchema,
  metadata: FlightMetadataSchema,
});

export const FlightSearchParamsSchema = z.object({
  origin: z.string().length(3).optional(),
  destination: z.string().length(3).optional(),
  airline: z.string().length(2).optional(),
  date: z.string().date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const FlightsResponseSchema = z.object({
  flights: z.array(FlightSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export const AirlinesResponseSchema = z.object({
  airlines: z.array(AirlineSchema),
});

export const AirportsResponseSchema = z.object({
  airports: z.array(AirportSchema),
});

export const HealthResponseSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  timestamp: z.string().datetime(),
  services: z.object({
    redis: z.enum(['up', 'down']),
    sources: z.record(z.enum(['up', 'down'])),
  }),
});

export type Airport = z.infer<typeof AirportSchema>;
export type Airline = z.infer<typeof AirlineSchema>;
export type FlightSchedule = z.infer<typeof FlightScheduleSchema>;
export type FlightMetadata = z.infer<typeof FlightMetadataSchema>;
export type Flight = z.infer<typeof FlightSchema>;
export type FlightSearchParams = z.infer<typeof FlightSearchParamsSchema>;
export type FlightsResponse = z.infer<typeof FlightsResponseSchema>;
export type AirlinesResponse = z.infer<typeof AirlinesResponseSchema>;
export type AirportsResponse = z.infer<typeof AirportsResponseSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;