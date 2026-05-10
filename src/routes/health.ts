import { Hono } from 'hono';
import { cacheService } from '../services/cacheService.js';
import { getEnabledAdapters } from '../adapters/index.js';

const health = new Hono();

health.get('/', async (c) => {
  const redisStatus = await cacheService.ping() ? 'up' : 'down';

  const sourceStatuses: Record<string, 'up' | 'down'> = {};
  const enabledAdapters = getEnabledAdapters();

  for (const adapter of enabledAdapters) {
    sourceStatuses[adapter.sourceName] = 'up';
  }

  const allSourcesUp = Object.values(sourceStatuses).every((status) => status === 'up');
  const redisUp = redisStatus === 'up';

  let overallStatus: 'healthy' | 'degraded' | 'unhealthy';

  if (redisUp && allSourcesUp) {
    overallStatus = 'healthy';
  } else if (redisUp || allSourcesUp) {
    overallStatus = 'degraded';
  } else {
    overallStatus = 'unhealthy';
  }

  const response = {
    status: overallStatus,
    timestamp: new Date().toISOString(),
    services: {
      redis: redisStatus,
      sources: sourceStatuses,
    },
  };

  const statusCode = overallStatus === 'healthy' ? 200 : overallStatus === 'degraded' ? 200 : 503;

  return c.json(response, statusCode);
});

health.get('/liveness', (c) => {
  return c.json({ status: 'ok' }, 200);
});

health.get('/readiness', async (c) => {
  const redisUp = await cacheService.ping();

  if (redisUp) {
    return c.json({ status: 'ready' }, 200);
  }

  return c.json({ status: 'not ready' }, 503);
});

export default health;