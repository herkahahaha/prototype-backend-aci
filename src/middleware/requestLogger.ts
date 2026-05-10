import { Hono } from 'hono';
import { logger } from '../utils/logger.js';

export function requestLogger() {
  return async (c: Hono.Context, next: Hono.Next) => {
    const start = Date.now();
    const requestId = crypto.randomUUID();

    c.res.headers.set('X-Request-ID', requestId);

    await next();

    const duration = Date.now() - start;
    const status = c.res.status;

    logger.info('Request completed', {
      requestId,
      method: c.req.method,
      path: c.req.path,
      status,
      duration: `${duration}ms`,
    });

    c.res.headers.set('X-Response-Time', `${duration}ms`);
  };
}

export function corsMiddleware() {
  return async (c: Hono.Context, next: Hono.Next) => {
    await next();

    c.res.headers.set('Access-Control-Allow-Origin', '*');
    c.res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    c.res.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
  };
}

export function securityHeaders() {
  return async (c: Hono.Context, next: Hono.Next) => {
    await next();

    c.res.headers.set('X-Content-Type-Options', 'nosniff');
    c.res.headers.set('X-Frame-Options', 'DENY');
    c.res.headers.set('X-XSS-Protection', '1; mode=block');
    c.res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  };
}