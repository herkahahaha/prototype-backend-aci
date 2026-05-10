import { Hono } from 'hono';
import { flightService } from '../services/flightService.js';

const airports = new Hono();

airports.get('/', async (c) => {
  try {
    const airportsList = await flightService.getAirports();

    return c.json({
      airports: airportsList,
    });
  } catch (error) {
    console.error('Get airports error:', error);
    return c.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      500
    );
  }
});

export default airports;