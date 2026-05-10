import { Hono } from 'hono';
import { flightService } from '../services/flightService.js';
import { validateFlightSearchParams } from '../schema/validation.js';
import { AdapterError } from '../adapters/base.js';
import type { FlightsResponse } from '../schema/canonical.js';

const flights = new Hono();

flights.get('/', async (c) => {
  try {
    const query = c.req.query();
    const params = validateFlightSearchParams(query);

    const result = await flightService.searchFlights(params);

    const response: FlightsResponse = {
      flights: result.flights,
      total: result.total,
      limit: params.limit,
      offset: params.offset,
    };

    if (result.sources.length > 0) {
      c.res.headers.set('X-Available-Sources', result.sources.join(','));
    }

    if (result.errors.length > 0) {
      c.res.headers.set('X-Source-Errors', result.errors.join(';'));
    }

    return c.json(response);
  } catch (error) {
    console.error('Flight search error:', error);

    if (error instanceof AdapterError) {
      return c.json(
        {
          error: 'External service error',
          message: error.message,
          source: error.source,
        },
        error.statusCode || 502
      );
    }

    return c.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      500
    );
  }
});

flights.get('/:id', async (c) => {
  try {
    const flightId = c.req.param('id');

    if (!flightId || flightId.length < 3) {
      return c.json(
        { error: 'Invalid flight ID' },
        400
      );
    }

    const flight = await flightService.getFlightById(flightId);

    if (!flight) {
      return c.json(
        { error: 'Flight not found' },
        404
      );
    }

    return c.json({ flight });
  } catch (error) {
    console.error('Get flight error:', error);
    return c.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      500
    );
  }
});

export default flights;