export { AirlineAAdapter, airlineAAdapter } from './airlineA.js';
export { AirlineBAdapter, airlineBAdapter } from './airlineB.js';
export type { FlightAdapter, AdapterResult, AdapterError } from './base.js';
export { CircuitBreakerState, fetchWithTimeout } from './base.js';
import { airlineAAdapter } from './airlineA.js';
import { airlineBAdapter } from './airlineB.js';
import type { FlightAdapter } from './base.js';

export const adapters: FlightAdapter[] = [airlineAAdapter, airlineBAdapter];

export function getEnabledAdapters(): FlightAdapter[] {
  return adapters.filter((adapter) => adapter.enabled);
}