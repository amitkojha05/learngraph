import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attempt, Document, Mastery, Question } from '../entities';
import { GraphService } from '../graph/graph.service';
import { MasteryService } from '../mastery/mastery.service';
import { EventBusService } from '../events/event-bus.service';
import { AiService } from '../ai/ai.service';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Document) private docs: Repository<Document>,
    @InjectRepository(Question) private questions: Repository<Question>,
    @InjectRepository(Attempt) private attempts: Repository<Attempt>,
    @InjectRepository(Mastery) private masteryRepo: Repository<Mastery>,
    private graph: GraphService,
    private mastery: MasteryService,
    private bus: EventBusService,
    private ai: AiService,
  ) {}

  async overview(userId: number) {
    const [documents, questionCount, attemptCount, correctCount] = await Promise.all([
      this.docs.count({ where: { userId } }),
      this.questions.count({ where: { userId } }),
      this.attempts.count({ where: { userId } }),
      this.attempts.count({ where: { userId, correct: true } }),
    ]);

    // Which prerequisites cause the most failures?
    const strugglesRaw = await this.masteryRepo.find({ where: { userId }, order: { score: 'ASC' }, take: 20 });
    const struggles = strugglesRaw
      .filter((r) => r.attempts >= 2 && r.score < 0.6)
      .slice(0, 8)
      .map((r) => ({
        concept: r.concept,
        score: Number(r.score.toFixed(2)),
        attempts: r.attempts,
        accuracy: r.attempts ? Number((r.correct / r.attempts).toFixed(2)) : 0,
      }));

    // Which concepts block the largest number of downstream topics?
    let bottlenecks: { name: string; blocks: number }[] = [];
    let graphOnline = this.graph.available;
    if (graphOnline) {
      try { bottlenecks = await this.graph.bottlenecks(userId, 8); } catch { graphOnline = false; }
    }

    return {
      totals: {
        documents,
        questions: questionCount,
        attempts: attemptCount,
        accuracy: attemptCount ? Number((correctCount / attemptCount).toFixed(2)) : 0,
      },
      streak: await this.mastery.streak(userId),
      events: await this.mastery.eventCounters(userId),
      eventsDriver: this.bus.driver,
      aiProvider: this.ai.provider,
      graphOnline,
      bottlenecks,
      struggles,
    };
  }
}
