import { Hono } from 'hono';
import { cors, serveStatic } from 'hono/middleware';
import { config } from './config.js';
import routes from './routes/index.js';
import { requestLogger, corsMiddleware, securityHeaders } from './middleware/index.js';
import { errorHandler, notFoundHandler } from './utils/errors.js';
import { logger } from './utils/logger.js';

const app = new Hono({
  strict: false,
});

app.use('*', requestLogger());
app.use('*', corsMiddleware());
app.use('*', securityHeaders());

app.get('/', (c) => {
  return c.json({
    name: config.app.name,
    version: '1.0.0',
    status: 'running',
    endpoints: {
      flights: '/api/v1/flights',
      airlines: '/api/v1/airlines',
      airports: '/api/v1/airports',
      health: '/api/v1/health',
    },
  });
});

app.route('/api/v1', routes);

app.notFound(notFoundHandler);
app.onError(errorHandler);

const port = config.app.port;

console.log(`🚀 Starting ${config.app.name} on port ${port}`);

export default {
  port,
  fetch: app.fetch,
};