import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attempt, Question } from '../entities';
import { AiService } from '../ai/ai.service';
import { GraphService } from '../graph/graph.service';
import { ContentService } from '../content/content.service';
import { MasteryService } from '../mastery/mastery.service';
import { EventBusService } from '../events/event-bus.service';
import { questionsAnswered } from '../common/metrics';

const DIFFICULTIES = ['easy', 'medium', 'hard', 'application', 'interview'];

@Injectable()
export class QuizService {
  constructor(
    @InjectRepository(Question) private questions: Repository<Question>,
    @InjectRepository(Attempt) private attempts: Repository<Attempt>,
    private ai: AiService,
    private graph: GraphService,
    private content: ContentService,
    private mastery: MasteryService,
    private bus: EventBusService,
  ) {}

  private toClient(q: Question) {
    return { id: q.id, concept: q.concept, difficulty: q.difficulty, prompt: q.prompt, options: q.options };
  }

  async generate(userId: number, concept: string, difficulty = 'medium', count = 3) {
    if (!DIFFICULTIES.includes(difficulty)) {
      throw new BadRequestException(`difficulty must be one of: ${DIFFICULTIES.join(', ')}`);
    }
    let siblings: string[] = [];
    let prereqs: string[] = [];
    let summary = '';
    if (this.graph.available) {
      siblings = await this.graph.listConceptNames(userId);
      if (siblings.length && !siblings.includes(concept)) {
        throw new BadRequestException(`"${concept}" is not in your knowledge graph yet — upload content that covers it first`);
      }
      prereqs = await this.graph.directPrereqs(userId, concept);
      const hood = await this.graph.neighborhood(userId, [concept]);
      summary = hood[0]?.summary || '';
    }
    const chunks = await this.content.searchChunks(userId, concept, 3);
    const generated = await this.ai.generateQuestions({
      concept,
      summary,
      difficulty,
      count: Math.min(Math.max(count, 1), 8),
      context: chunks.map((c) => c.content).join('\n---\n'),
      siblingConcepts: siblings,
      prereqs,
    });
    const saved = await this.questions.save(
      generated.map((g) =>
        this.questions.create({
          userId,
          concept,
          difficulty,
          prompt: g.prompt,
          options: g.options,
          answerIndex: g.answerIndex,
          explanation: g.explanation || '',
          source: this.ai.provider,
        }),
      ),
    );
    await this.bus.publish('QuestionGenerated', userId, { concept, difficulty, count: saved.length });
    return saved.map((q) => this.toClient(q));
  }

  /** Adaptive selection: due reviews first, then weakest concept, then most recent material. */
  async next(userId: number, concept?: string, limit = 3) {
    let target = concept;
    let reason = 'requested';
    if (!target) {
      const due = await this.mastery.dueConcepts(userId);
      if (due.length) { target = due[0]; reason = 'due-review'; }
    }
    if (!target) {
      const ov = await this.mastery.overview(userId);
      const weak = (ov.concepts || []).find((c: any) => c.status !== 'mastered');
      if (weak) { target = weak.concept; reason = 'weakest-concept'; }
    }
    if (!target) {
      const recent = await this.questions.findOne({ where: { userId }, order: { createdAt: 'DESC' } });
      if (recent) { target = recent.concept; reason = 'recent-material'; }
    }
    if (!target && this.graph.available) {
      const names = await this.graph.listConceptNames(userId);
      if (names.length) { target = names[0]; reason = 'first-concept'; }
    }
    if (!target) return { concept: null, reason: 'no-content', questions: [] };

    let pool = await this.questions.find({ where: { userId, concept: target } });
    if (!pool.length) {
      const qs = await this.generate(userId, target, 'medium', limit);
      return { concept: target, reason: `${reason} (auto-generated)`, questions: qs };
    }
    const attempted = new Set(
      (await this.attempts.find({ where: { userId, concept: target } })).map((a) => a.questionId),
    );
    const fresh = pool.filter((q) => !attempted.has(q.id));
    const pick = (fresh.length ? fresh : pool).slice(0, limit);
    return { concept: target, reason, questions: pick.map((q) => this.toClient(q)) };
  }

  async answer(userId: number, questionId: number, answerIndex: number, timeMs = 0) {
    const q = await this.questions.findOne({ where: { id: questionId, userId } });
    if (!q) throw new BadRequestException('Question not found');
    const correct = answerIndex === q.answerIndex;
    await this.attempts.save(this.attempts.create({ userId, questionId, concept: q.concept, correct, timeMs }));
    questionsAnswered.inc({ correct: String(correct) });
    // Mastery, SM-2 scheduling, streaks, and analytics all update via the event stream — not inline.
    await this.bus.publish('QuestionAnswered', userId, {
      questionId, concept: q.concept, correct, timeMs, difficulty: q.difficulty,
    });
    return { correct, correctIndex: q.answerIndex, explanation: q.explanation, concept: q.concept };
  }
}
