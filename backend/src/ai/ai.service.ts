import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ExtractedConcept { name: string; summary: string }
export interface ExtractedGraph {
  concepts: ExtractedConcept[];
  prerequisites: { from: string; to: string }[]; // "from" REQUIRES "to"
}
export interface GeneratedQuestion {
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

const STOPWORDS = new Set([
  'The', 'This', 'That', 'These', 'Those', 'A', 'An', 'It', 'In', 'On', 'For', 'And',
  'But', 'With', 'From', 'When', 'What', 'How', 'Why', 'Then', 'If', 'As', 'To', 'Of',
  'Chapter', 'Section', 'Introduction', 'Overview', 'Summary', 'Conclusion', 'Example',
]);

@Injectable()
export class AiService {
  private readonly log = new Logger(AiService.name);
  readonly provider: string;

  constructor(private cfg: ConfigService) {
    const requested = (cfg.get('AI_PROVIDER') || 'mock').toLowerCase();
    const hasKey =
      (requested === 'anthropic' && !!cfg.get('ANTHROPIC_API_KEY')) ||
      (requested === 'openai' && !!cfg.get('OPENAI_API_KEY'));
    this.provider = hasKey ? requested : 'mock';
    if (requested !== this.provider) {
      this.log.warn(`AI_PROVIDER=${requested} but no API key found — falling back to mock mode`);
    }
    this.log.log(`AI provider: ${this.provider}`);
  }

  // ---------- LLM plumbing (raw fetch, no SDK) ----------

  private async complete(system: string, user: string): Promise<string> {
    if (this.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': this.cfg.get('ANTHROPIC_API_KEY'),
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.cfg.get('AI_MODEL', 'claude-sonnet-4-6'),
          max_tokens: 2048,
          system,
          messages: [{ role: 'user', content: user }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
      const data: any = await res.json();
      return (data.content || []).map((b: any) => b.text || '').join('');
    }
    if (this.provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.cfg.get('OPENAI_API_KEY')}`,
        },
        body: JSON.stringify({
          model: this.cfg.get('AI_MODEL', 'gpt-4o-mini'),
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI API ${res.status}: ${await res.text()}`);
      const data: any = await res.json();
      return data.choices?.[0]?.message?.content || '';
    }
    throw new Error('complete() called in mock mode');
  }

  private parseJson<T>(raw: string): T {
    const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  }

  // ---------- Concept extraction ----------

  async extractGraph(text: string): Promise<ExtractedGraph> {
    if (this.provider === 'mock') return this.mockExtract(text);
    try {
      const raw = await this.complete(
        'You extract learning concepts and prerequisite relations from educational content. ' +
          'Respond with JSON only, no prose, no markdown fences. Schema: ' +
          '{"concepts":[{"name":string,"summary":string}],"prerequisites":[{"from":string,"to":string}]} ' +
          'where "from" REQUIRES "to" (to must be learned first). Use 5-15 concise concept names. ' +
          'Every prerequisite endpoint must appear in concepts.',
        text.slice(0, 12000),
      );
      const parsed = this.parseJson<ExtractedGraph>(raw);
      if (!parsed.concepts?.length) throw new Error('empty extraction');
      return this.sanitizeGraph(parsed);
    } catch (e) {
      this.log.warn(`LLM extraction failed (${e}); using heuristic fallback`);
      return this.mockExtract(text);
    }
  }

  private sanitizeGraph(g: ExtractedGraph): ExtractedGraph {
    const names = new Set(g.concepts.map((c) => c.name.trim()));
    return {
      concepts: g.concepts.map((c) => ({ name: c.name.trim(), summary: (c.summary || '').trim() })),
      prerequisites: (g.prerequisites || []).filter(
        (p) => names.has(p.from?.trim()) && names.has(p.to?.trim()) && p.from.trim() !== p.to.trim(),
      ).map((p) => ({ from: p.from.trim(), to: p.to.trim() })),
    };
  }

  /** Deterministic heuristic extraction so the whole app runs with zero API keys. */
  private mockExtract(text: string): ExtractedGraph {
    const headings = [...text.matchAll(/^#{1,4}\s+(.+)$/gm)].map((m) => m[1].trim());
    let concepts: ExtractedConcept[] = [];

    if (headings.length >= 2) {
      const sections = text.split(/^#{1,4}\s+.+$/gm).slice(1);
      concepts = headings.slice(0, 15).map((h, i) => ({
        name: h.replace(/[*_`#]/g, '').trim(),
        summary: (sections[i] || '').trim().split(/(?<=[.!?])\s+/)[0]?.slice(0, 220) || '',
      }));
    } else {
      const freq = new Map<string, number>();
      for (const m of text.matchAll(/\b([A-Z][a-zA-Z]+(?: [A-Z][a-zA-Z]+){0,2})\b/g)) {
        const term = m[1];
        if (STOPWORDS.has(term.split(' ')[0])) continue;
        if (term.length < 4) continue;
        freq.set(term, (freq.get(term) || 0) + 1);
      }
      concepts = [...freq.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([name]) => {
          const sentence = text.split(/(?<=[.!?])\s+/).find((s) => s.includes(name)) || '';
          return { name, summary: sentence.slice(0, 220) };
        });
    }

    concepts = concepts.filter((c, i, arr) => arr.findIndex((x) => x.name === c.name) === i);
    // Document order approximates learning order: each concept requires the previous one.
    const prerequisites = concepts.slice(1).map((c, i) => ({ from: c.name, to: concepts[i].name }));
    return { concepts, prerequisites };
  }

  // ---------- Quiz generation ----------

  async generateQuestions(opts: {
    concept: string;
    summary: string;
    difficulty: string;
    count: number;
    context: string;
    siblingConcepts: string[];
    prereqs: string[];
  }): Promise<GeneratedQuestion[]> {
    if (this.provider !== 'mock') {
      try {
        const raw = await this.complete(
          'You write multiple-choice quiz questions grounded in provided material. Respond with JSON only: ' +
            '{"questions":[{"prompt":string,"options":[string x4],"answerIndex":number,"explanation":string}]}',
          `Concept: ${opts.concept}\nDifficulty: ${opts.difficulty}\nCount: ${opts.count}\n` +
            `Known prerequisites of this concept: ${opts.prereqs.join(', ') || 'none'}\n` +
            `Source material:\n${opts.context.slice(0, 6000)}`,
        );
        const parsed = this.parseJson<{ questions: GeneratedQuestion[] }>(raw);
        const qs = (parsed.questions || []).filter(
          (q) => q.options?.length >= 2 && q.answerIndex >= 0 && q.answerIndex < q.options.length,
        );
        if (qs.length) return qs.slice(0, opts.count);
      } catch (e) {
        this.log.warn(`LLM quiz generation failed (${e}); using template fallback`);
      }
    }
    return this.mockQuestions(opts);
  }

  private shuffleWithAnswer(correct: string, distractors: string[]) {
    const options = [correct, ...distractors.slice(0, 3)];
    while (options.length < 4) options.push(`None of the above (${options.length})`);
    const order = options
      .map((o, i) => ({ o, r: (i * 2654435761) % 97 }))
      .sort((a, b) => a.r - b.r)
      .map((x) => x.o);
    return { options: order, answerIndex: order.indexOf(correct) };
  }

  private mockQuestions(opts: {
    concept: string; summary: string; difficulty: string; count: number;
    siblingConcepts: string[]; prereqs: string[];
  }): GeneratedQuestion[] {
    const out: GeneratedQuestion[] = [];
    const others = opts.siblingConcepts.filter((s) => s !== opts.concept && !opts.prereqs.includes(s));

    if (opts.prereqs.length) {
      const { options, answerIndex } = this.shuffleWithAnswer(opts.prereqs[0], others);
      out.push({
        prompt: `In this material's prerequisite structure, which concept should you be comfortable with before studying "${opts.concept}"?`,
        options,
        answerIndex,
        explanation: `The knowledge graph marks "${opts.prereqs[0]}" as a direct prerequisite of "${opts.concept}".`,
      });
    }
    if (opts.summary) {
      const wrongs = others.slice(0, 3).map((o) => `It is primarily concerned with ${o}.`);
      const correct = opts.summary.length > 140 ? opts.summary.slice(0, 140) + '…' : opts.summary;
      const { options, answerIndex } = this.shuffleWithAnswer(correct, wrongs);
      out.push({
        prompt: `Which statement best describes "${opts.concept}" as presented in the source material?`,
        options,
        answerIndex,
        explanation: `Taken from the source description of "${opts.concept}".`,
      });
    }
    const { options, answerIndex } = this.shuffleWithAnswer(
      opts.concept,
      others.length ? others : ['General knowledge', 'Trivia', 'None of these'],
    );
    out.push({
      prompt:
        opts.difficulty === 'easy'
          ? `Which of these concepts appears in the material you uploaded?`
          : `A learner has mastered ${opts.prereqs.join(' and ') || 'the basics'} and wants the next step this material builds toward. Which concept is it?`,
      options,
      answerIndex,
      explanation: `"${opts.concept}" is a node in your knowledge graph${opts.prereqs.length ? ` that builds on ${opts.prereqs.join(', ')}` : ''}.`,
    });
    return out.slice(0, Math.max(1, opts.count));
  }

  // ---------- Tutor ----------

  async tutorAnswer(opts: {
    question: string;
    conceptContext: string;
    chunkContext: string;
    masteryContext: string;
  }): Promise<string> {
    if (this.provider !== 'mock') {
      try {
        return await this.complete(
          'You are a patient tutor. Ground every answer in the provided knowledge-graph context, source ' +
            'excerpts, and learner mastery data. Address weak prerequisites explicitly. Be concise and concrete.',
          `Learner question: ${opts.question}\n\n[Knowledge graph]\n${opts.conceptContext}\n\n` +
            `[Source excerpts]\n${opts.chunkContext}\n\n[Learner mastery]\n${opts.masteryContext}`,
        );
      } catch (e) {
        this.log.warn(`LLM tutor failed (${e}); using mock answer`);
      }
    }
    return (
      `Here's what I can ground in your knowledge graph:\n\n${opts.conceptContext || 'No matching concepts yet — upload some content first.'}\n\n` +
      `Most relevant excerpts from your material:\n${opts.chunkContext || '(none found)'}\n\n` +
      `Your mastery picture:\n${opts.masteryContext || '(no attempts yet)'}\n\n` +
      `Mock mode note: set ANTHROPIC_API_KEY or OPENAI_API_KEY to get a synthesized tutoring answer instead of raw retrieved context.`
    );
  }

  // ---------- Embeddings ----------

  async embed(texts: string[]): Promise<number[][]> {
    if (this.provider === 'openai') {
      try {
        const res = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${this.cfg.get('OPENAI_API_KEY')}`,
          },
          body: JSON.stringify({ model: 'text-embedding-3-small', input: texts }),
        });
        if (res.ok) {
          const data: any = await res.json();
          return data.data.map((d: any) => d.embedding);
        }
      } catch (e) {
        this.log.warn(`OpenAI embeddings failed (${e}); using hashed embeddings`);
      }
    }
    // Deterministic hashed bag-of-words embedding (256-dim) — works offline, fine for demo-scale retrieval.
    return texts.map((t) => AiService.hashEmbed(t));
  }

  static hashEmbed(text: string, dims = 256): number[] {
    const v = new Array(dims).fill(0);
    for (const word of text.toLowerCase().split(/[^a-z0-9]+/)) {
      if (word.length < 3) continue;
      let h = 2166136261;
      for (let i = 0; i < word.length; i++) {
        h ^= word.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      v[Math.abs(h) % dims] += 1;
    }
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    return v.map((x) => x / norm);
  }

  static cosine(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    let dot = 0;
    for (let i = 0; i < n; i++) dot += a[i] * b[i];
    return dot;
  }
}
