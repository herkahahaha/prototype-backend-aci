import { readFileSync } from 'fs';
import { z } from 'zod';
import { parse } from 'yaml';

const AppConfigSchema = z.object({
  app: z.object({
    name: z.string(),
    port: z.number(),
    env: z.enum(['development', 'staging', 'production']),
  }),
  redis: z.object({
    url: z.string(),
    ttl: z.number(),
  }),
  cache: z.object({
    defaultTTL: z.number(),
    flightTTL: z.number(),
    airlineTTL: z.number(),
    airportTTL: z.number(),
  }),
  sources: z.record(z.object({
    name: z.string(),
    baseUrl: z.string(),
    timeout: z.number(),
    retryAttempts: z.number(),
    enabled: z.boolean(),
  })),
  circuitBreaker: z.object({
    failureThreshold: z.number(),
    resetTimeout: z.number(),
    halfOpenAttempts: z.number(),
  }),
  logging: z.object({
    level: z.enum(['debug', 'info', 'warn', 'error']),
    format: z.enum(['json', 'text']),
  }),
});

function loadEnvVars(): Record<string, string> {
  const envVars: Record<string, string> = {};

  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      envVars[key] = value;
    }
  }

  return envVars;
}

function interpolateEnvVars(content: string, envVars: Record<string, string>): string {
  let result = content;

  for (const [key, value] of Object.entries(envVars)) {
    const pattern = new RegExp(`\\$\\{${key}\\}`, 'g');
    result = result.replace(pattern, value);
  }

  result = result.replace(/\$\{[A-Z_]+\}/g, '');

  return result;
}

function loadConfig(): z.infer<typeof AppConfigSchema> {
  try {
    const configPath = process.env.CONFIG_PATH || './config.yaml';
    const fileContent = readFileSync(configPath, 'utf-8');
    const envVars = loadEnvVars();
    const interpolatedContent = interpolateEnvVars(fileContent, envVars);
    const config = parse(interpolatedContent);

    return AppConfigSchema.parse(config);
  } catch (error) {
    console.error('Failed to load config:', error);
    throw new Error('Invalid configuration');
  }
}

export const config = loadConfig();

export type Config = typeof config;