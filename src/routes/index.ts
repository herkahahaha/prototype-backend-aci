import { Hono } from 'hono';
import flights from './flights.js';
import airlines from './airlines.js';
import airports from './airports.js';
import health from './health.js';

const routes = new Hono();

routes.route('/flights', flights);
routes.route('/airlines', airlines);
routes.route('/airports', airports);
routes.route('/health', health);

export default routes;