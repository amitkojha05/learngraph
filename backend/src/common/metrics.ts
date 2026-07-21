import { collectDefaultMetrics, Counter, Histogram, Registry } from 'prom-client';

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const httpDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.3, 1, 3, 10],
  registers: [registry],
});

export const eventsProcessed = new Counter({
  name: 'learning_events_processed_total',
  help: 'Learning events consumed by the mastery engine',
  labelNames: ['type'],
  registers: [registry],
});

export const questionsAnswered = new Counter({
  name: 'questions_answered_total',
  help: 'Quiz answers graded',
  labelNames: ['correct'],
  registers: [registry],
});
