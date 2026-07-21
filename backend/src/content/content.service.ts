import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Chunk, Document } from '../entities';
import { AiService } from '../ai/ai.service';
import { GraphService } from '../graph/graph.service';
import { EventBusService } from '../events/event-bus.service';

@Injectable()
export class ContentService {
  private readonly log = new Logger(ContentService.name);

  constructor(
    @InjectRepository(Document) private docs: Repository<Document>,
    @InjectRepository(Chunk) private chunks: Repository<Chunk>,
    private ai: AiService,
    private graph: GraphService,
    private bus: EventBusService,
  ) {}

  list(userId: number) {
    return this.docs.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }

  async ingestText(userId: number, title: string, text: string, sourceType = 'text') {
    const doc = await this.docs.save(this.docs.create({ userId, title, sourceType, status: 'processing' }));
    // Fire-and-forget: the request returns immediately; the pipeline runs async and the UI polls status.
    void this.pipeline(doc, text).catch(async (e) => {
      this.log.error(`Ingestion failed for doc ${doc.id}: ${e}`);
      await this.docs.update(doc.id, { status: 'failed', error: String(e).slice(0, 500) });
    });
    return doc;
  }

  async ingestPdf(userId: number, title: string, buffer: Buffer) {
    const mod: any = await import('pdf-parse');
    const pdfParse = mod.default || mod;
    const parsed = await pdfParse(buffer);
    return this.ingestText(userId, title, parsed.text, 'pdf');
  }

  private async pipeline(doc: Document, text: string) {
    // 1. Chunk + embed for vector retrieval
    const pieces = this.chunkText(text);
    const embeddings = await this.ai.embed(pieces);
    await this.chunks.save(
      pieces.map((content, i) =>
        this.chunks.create({ documentId: doc.id, userId: doc.userId, content, embedding: embeddings[i] }),
      ),
    );

    // 2. LLM (or heuristic) concept + prerequisite extraction -> Neo4j
    const graph = await this.ai.extractGraph(text);
    if (this.graph.available) {
      await this.graph.upsertConcepts(doc.userId, graph.concepts, graph.prerequisites);
    } else {
      this.log.warn('Neo4j unavailable — extracted concepts were not persisted to the graph');
    }

    await this.docs.update(doc.id, {
      status: 'ready',
      conceptCount: graph.concepts.length,
      chunkCount: pieces.length,
    });
    await this.bus.publish('DocumentIngested', doc.userId, {
      documentId: doc.id,
      title: doc.title,
      concepts: graph.concepts.map((c) => c.name),
    });
  }

  private chunkText(text: string, size = 1100, overlap = 150): string[] {
    const clean = text.replace(/\r/g, '').trim();
    if (clean.length <= size) return clean ? [clean] : [];
    const out: string[] = [];
    for (let i = 0; i < clean.length; i += size - overlap) out.push(clean.slice(i, i + size));
    return out;
  }

  async status(userId: number, id: number) {
    const doc = await this.docs.findOne({ where: { id, userId } });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  /** Vector search over the user's chunks (cosine over stored embeddings). */
  async searchChunks(userId: number, query: string, k = 4) {
    const [qv] = await this.ai.embed([query]);
    const rows = await this.chunks.find({ where: { userId } });
    return rows
      .map((c) => ({ content: c.content, score: AiService.cosine(qv, c.embedding) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  }
}
