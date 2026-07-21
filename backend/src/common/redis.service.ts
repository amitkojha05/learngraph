import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/** Optional cache layer — every method degrades to a no-op if Redis is down. */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly log = new Logger(RedisService.name);
  private client: Redis;
  private healthy = false;

  constructor(cfg: ConfigService) {
    this.client = new Redis(cfg.get('REDIS_URL', 'redis://localhost:6379'), {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    });
    this.client
      .connect()
      .then(() => {
        this.healthy = true;
        this.log.log('Connected to Redis');
      })
      .catch((e) => this.log.warn(`Redis unavailable — caching disabled (${e.message})`));
    this.client.on('error', () => undefined);
  }

  async onModuleDestroy() {
    try { await this.client.quit(); } catch { /* ignore */ }
  }

  isHealthy() { return this.healthy; }

  async get(key: string): Promise<string | null> {
    if (!this.healthy) return null;
    try { return await this.client.get(key); } catch { return null; }
  }

  async set(key: string, value: string, ttlSeconds?: number) {
    if (!this.healthy) return;
    try {
      if (ttlSeconds) await this.client.set(key, value, 'EX', ttlSeconds);
      else await this.client.set(key, value);
    } catch { /* ignore */ }
  }

  async incr(key: string): Promise<number> {
    if (!this.healthy) return 0;
    try { return await this.client.incr(key); } catch { return 0; }
  }

  async del(key: string) {
    if (!this.healthy) return;
    try { await this.client.del(key); } catch { /* ignore */ }
  }
}

@Global()
@Module({ providers: [RedisService], exports: [RedisService] })
export class RedisModule {}
