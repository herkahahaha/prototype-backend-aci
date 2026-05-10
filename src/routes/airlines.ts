import { Hono } from 'hono';
import { flightService } from '../services/flightService.js';

const airlines = new Hono();

airlines.get('/', async (c) => {
  try {
    const airlinesList = await flightService.getAirlines();

    return c.json({
      airlines: airlinesList,
    });
  } catch (error) {
    console.error('Get airlines error:', error);
    return c.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      500
    );
  }
});

export default airlines;