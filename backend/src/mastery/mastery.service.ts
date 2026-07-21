import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Mastery } from '../entities';
import { EventBusService, LearningEvent } from '../events/event-bus.service';
import { RedisService } from '../common/redis.service';
import { eventsProcessed } from '../common/metrics';

const MASTERED = 0.8;
const WEAK = 0.5;

/**
 * Mastery engine — a Kafka consumer in spirit: it never runs inline with the request path.
 * QuestionAnswered events drive an EMA mastery score plus SM-2 spaced-repetition scheduling.
 */
@Injectable()
export class MasteryService implements OnModuleInit {
  private readonly log = new Logger(MasteryService.name);

  constructor(
    @InjectRepository(Mastery) private repo: Repository<Mastery>,
    private bus: EventBusService,
    private redis: RedisService,
  ) {}

  onModuleInit() {
    this.bus.subscribe((e) => this.handleEvent(e));
  }

  async handleEvent(evt: LearningEvent) {
    eventsProcessed.inc({ type: evt.type });
    await this.redis.incr(`analytics:${evt.userId}:events:${evt.type}`);
    await this.redis.incr(`analytics:${evt.userId}:events:total`);

    if (evt.type === 'QuestionAnswered') {
      await this.applyAnswer(evt.userId, evt.payload.concept, !!evt.payload.correct, evt.payload.timeMs || 0, evt.payload.difficulty || 'medium');
      if (evt.payload.correct) {
        const today = new Date().toISOString().slice(0, 10);
        const last = await this.redis.get(`streak:${evt.userId}:last`);
        if (last !== today) {
          await this.redis.incr(`streak:${evt.userId}:days`);
          await this.redis.set(`streak:${evt.userId}:last`, today);
        }
      }
    }
  }

  private async applyAnswer(userId: number, concept: string, correct: boolean, timeMs: number, difficulty: string) {
    let m = await this.repo.findOne({ where: { userId, concept } });
    if (!m) m = this.repo.create({ userId, concept, score: 0, easiness: 2.5, intervalDays: 0, reps: 0, attempts: 0, correct: 0 });

    const before = m.score;
    const weight = difficulty === 'hard' || difficulty === 'interview' ? 0.4 : difficulty === 'easy' ? 0.2 : 0.3;
    m.score = Math.min(1, Math.max(0, m.score + weight * ((correct ? 1 : 0) - m.score)));
    m.attempts += 1;
    if (correct) m.correct += 1;
    m.lastAnsweredAt = new Date();

    // SM-2: quality 5 = fast+correct, 4 = correct, 2 = incorrect
    const q = correct ? (timeMs > 0 && timeMs < 20000 ? 5 : 4) : 2;
    if (q < 3) {
      m.reps = 0;
      m.intervalDays = 0;
      m.dueAt = new Date(Date.now() + 10 * 60 * 1000); // retry in 10 minutes
    } else {
      m.reps += 1;
      m.intervalDays = m.reps === 1 ? 1 : m.reps === 2 ? 6 : Math.round(m.intervalDays * m.easiness);
      m.easiness = Math.max(1.3, m.easiness + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
      m.dueAt = new Date(Date.now() + m.intervalDays * 24 * 60 * 60 * 1000);
    }
    await this.repo.save(m);
    await this.redis.del(`mastery:${userId}`);

    if (before < MASTERED && m.score >= MASTERED) {
      await this.bus.publish('ConceptMastered', userId, { concept, score: m.score });
    }
    if (before >= WEAK && m.score < WEAK) {
      await this.bus.publish('ConceptForgotten', userId, { concept, score: m.score });
    }
    this.log.debug(`mastery ${concept} ${before.toFixed(2)} -> ${m.score.toFixed(2)} (due ${m.dueAt?.toISOString()})`);
  }

  async overview(userId: number) {
    const cached = await this.redis.get(`mastery:${userId}`);
    if (cached) return JSON.parse(cached);
    const rows = await this.repo.find({ where: { userId }, order: { score: 'ASC' } });
    const now = new Date();
    const result = {
      concepts: rows.map((m) => ({
        concept: m.concept,
        score: Number(m.score.toFixed(3)),
        attempts: m.attempts,
        correct: m.correct,
        dueAt: m.dueAt,
        due: !!m.dueAt && m.dueAt <= now,
        status: m.score >= MASTERED ? 'mastered' : m.score < WEAK ? 'weak' : 'learning',
      })),
      mastered: rows.filter((m) => m.score >= MASTERED).length,
      weak: rows.filter((m) => m.score < WEAK && m.attempts > 0).length,
      dueReviews: rows.filter((m) => m.dueAt && m.dueAt <= now).length,
    };
    await this.redis.set(`mastery:${userId}`, JSON.stringify(result), 30);
    return result;
  }

  async scoresFor(userId: number, concepts: string[]): Promise<Record<string, number>> {
    if (!concepts.length) return {};
    const rows = await this.repo
      .createQueryBuilder('m')
      .where('m.userId = :userId', { userId })
      .andWhere('m.concept IN (:...concepts)', { concepts })
      .getMany();
    const map: Record<string, number> = {};
    for (const r of rows) map[r.concept] = r.score;
    return map;
  }

  async dueConcepts(userId: number): Promise<string[]> {
    const rows = await this.repo
      .createQueryBuilder('m')
      .where('m.userId = :userId AND m.dueAt IS NOT NULL AND m.dueAt <= now()', { userId })
      .orderBy('m.dueAt', 'ASC')
      .getMany();
    return rows.map((r) => r.concept);
  }

  async streak(userId: number): Promise<number> {
    return Number((await this.redis.get(`streak:${userId}:days`)) || 0);
  }

  async eventCounters(userId: number) {
    const types = ['SessionStarted', 'DocumentIngested', 'QuestionGenerated', 'QuestionAnswered', 'ConceptMastered', 'ConceptForgotten', 'TutorAsked', 'total'];
    const out: Record<string, number> = {};
    for (const t of types) out[t] = Number((await this.redis.get(`analytics:${userId}:events:${t}`)) || 0);
    return out;
  }
}
