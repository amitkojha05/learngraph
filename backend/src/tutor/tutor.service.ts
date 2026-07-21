import { Injectable } from '@nestjs/common';
import { AiService } from '../ai/ai.service';
import { GraphService } from '../graph/graph.service';
import { ContentService } from '../content/content.service';
import { MasteryService } from '../mastery/mastery.service';
import { EventBusService } from '../events/event-bus.service';

interface TraceStep { node: string; detail: string }

/**
 * Graph-aware tutor. A LangGraph-style pipeline of explicit nodes:
 *   match-concepts -> vector-retrieve -> graph-context -> mastery-lookup -> synthesize
 * Each node's output is recorded in a trace the UI can show. The synthesize node is where
 * @langchain/langgraph can be swapped in without touching the rest of the pipeline.
 */
@Injectable()
export class TutorService {
  constructor(
    private ai: AiService,
    private graph: GraphService,
    private content: ContentService,
    private mastery: MasteryService,
    private bus: EventBusService,
  ) {}

  async ask(userId: number, question: string) {
    const trace: TraceStep[] = [];

    // Node 1 — match graph concepts mentioned in (or semantically near) the question
    let concepts: string[] = [];
    if (this.graph.available) {
      const all = await this.graph.listConceptNames(userId);
      const q = question.toLowerCase();
      concepts = all.filter((n) => q.includes(n.toLowerCase())).slice(0, 4);
      if (!concepts.length && all.length) {
        const [qv] = await this.ai.embed([question]);
        concepts = all
          .map((n) => ({ n, s: AiService.cosine(qv, AiService.hashEmbed(n)) }))
          .sort((a, b) => b.s - a.s)
          .slice(0, 2)
          .map((r) => r.n);
      }
      trace.push({
        node: 'match-concepts',
        detail: concepts.length ? `Matched: ${concepts.join(', ')}` : 'No graph concepts matched',
      });
    } else {
      trace.push({ node: 'match-concepts', detail: 'Neo4j offline — skipping graph grounding' });
    }

    // Node 2 — vector retrieval over the learner's own material
    const chunks = await this.content.searchChunks(userId, question, 4);
    trace.push({
      node: 'vector-retrieve',
      detail: chunks.length
        ? `Retrieved ${chunks.length} excerpts (top cosine ${chunks[0].score.toFixed(2)})`
        : 'No source material uploaded yet',
    });

    // Node 3 — prerequisite neighborhood from Neo4j
    let hood: { name: string; summary: string; prereqs: string[]; unlocks: string[] }[] = [];
    if (this.graph.available && concepts.length) {
      hood = await this.graph.neighborhood(userId, concepts);
      trace.push({
        node: 'graph-context',
        detail: hood.map((h) => `${h.name} ← requires [${h.prereqs.join(', ') || 'nothing'}]`).join('; '),
      });
    }

    // Node 4 — mastery of the matched concepts and their prerequisites
    const wanted = [...new Set([...concepts, ...hood.flatMap((h) => h.prereqs)])];
    const scores = await this.mastery.scoresFor(userId, wanted);
    const masteryLines = wanted.map(
      (c) => `${c}: ${c in scores ? Math.round(scores[c] * 100) + '% mastery' : 'no attempts yet'}`,
    );
    trace.push({
      node: 'mastery-lookup',
      detail: masteryLines.length ? masteryLines.join('; ') : 'No mastery data yet',
    });

    // Node 5 — synthesize
    const conceptContext = hood
      .map((h) => `${h.name}: ${h.summary}\n  requires: ${h.prereqs.join(', ') || 'nothing'}\n  unlocks: ${h.unlocks.join(', ') || 'nothing yet'}`)
      .join('\n');
    const chunkContext = chunks.map((c, i) => `[${i + 1}] ${c.content.slice(0, 400)}`).join('\n');
    const answer = await this.ai.tutorAnswer({
      question,
      conceptContext,
      chunkContext,
      masteryContext: masteryLines.join('\n'),
    });
    trace.push({ node: 'synthesize', detail: `Answer generated via ${this.ai.provider}` });

    await this.bus.publish('TutorAsked', userId, { question: question.slice(0, 200), concepts });
    return {
      answer,
      trace,
      concepts,
      excerpts: chunks.map((c) => ({ preview: c.content.slice(0, 240), score: Number(c.score.toFixed(3)) })),
    };
  }
}
