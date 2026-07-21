import { Injectable, NotFoundException } from '@nestjs/common';
import { GraphService } from '../graph/graph.service';
import { MasteryService } from '../mastery/mastery.service';

/**
 * Learning path planner: pulls the full prerequisite closure of a target concept from Neo4j,
 * topologically sorts it (Kahn's algorithm, prerequisites first), and overlays live mastery
 * so the plan shows exactly which steps are done, weak, or untouched.
 */
@Injectable()
export class PathService {
  constructor(private graph: GraphService, private mastery: MasteryService) {}

  async plan(userId: number, target: string) {
    const sub = await this.graph.prerequisiteSubgraph(userId, target);
    if (!sub.length || !sub.find((n) => n.name === target)) {
      throw new NotFoundException(`Concept "${target}" is not in your knowledge graph`);
    }
    const byName = new Map(sub.map((n) => [n.name, n]));
    const indeg = new Map(sub.map((n) => [n.name, n.prereqs.length]));
    const dependents = new Map<string, string[]>();
    for (const n of sub) {
      for (const p of n.prereqs) {
        if (!dependents.has(p)) dependents.set(p, []);
        dependents.get(p).push(n.name);
      }
    }
    const queue = sub.filter((n) => n.prereqs.length === 0).map((n) => n.name).sort();
    const order: string[] = [];
    while (queue.length) {
      const cur = queue.shift();
      order.push(cur);
      for (const d of dependents.get(cur) || []) {
        indeg.set(d, indeg.get(d) - 1);
        if (indeg.get(d) === 0) queue.push(d);
      }
    }
    for (const n of sub) if (!order.includes(n.name)) order.push(n.name); // cycle fallback

    const scores = await this.mastery.scoresFor(userId, order);
    const steps = order.map((name, i) => {
      const node = byName.get(name);
      const score = name in scores ? Number(scores[name].toFixed(3)) : null;
      const status =
        score == null ? 'not-started' : score >= 0.8 ? 'mastered' : score < 0.5 ? 'weak' : 'learning';
      return { step: i + 1, concept: name, summary: node.summary, prereqs: node.prereqs, score, status };
    });
    const next = steps.find((s) => s.status !== 'mastered');
    return { target, steps, nextUp: next ? next.concept : null };
  }
}
