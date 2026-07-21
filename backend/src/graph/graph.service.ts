import { Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import neo4j, { Driver } from 'neo4j-driver';

export interface GraphNode { name: string; summary: string }
export interface GraphLink { from: string; to: string } // from REQUIRES to

@Injectable()
export class GraphService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(GraphService.name);
  private driver: Driver;
  available = false;

  constructor(private cfg: ConfigService) {}

  async onModuleInit() {
    const uri = this.cfg.get('NEO4J_URI', 'bolt://localhost:7687');
    this.driver = neo4j.driver(
      uri,
      neo4j.auth.basic(this.cfg.get('NEO4J_USER', 'neo4j'), this.cfg.get('NEO4J_PASSWORD', 'learngraph')),
    );
    try {
      await this.driver.verifyConnectivity();
      await this.run(
        'CREATE CONSTRAINT concept_key IF NOT EXISTS FOR (c:Concept) REQUIRE (c.userId, c.name) IS UNIQUE',
      );
      this.available = true;
      this.log.log(`Connected to Neo4j at ${uri}`);
    } catch (e) {
      this.log.error(`Neo4j unavailable at ${uri} — graph endpoints will return 503. (${e})`);
    }
  }

  async onModuleDestroy() {
    await this.driver?.close();
  }

  private ensure() {
    if (!this.available) {
      throw new ServiceUnavailableException(
        'Neo4j is not connected. Start it with `docker compose up neo4j` and restart the backend.',
      );
    }
  }

  private async run(cypher: string, params: Record<string, any> = {}) {
    const session = this.driver.session();
    try {
      return await session.run(cypher, params);
    } finally {
      await session.close();
    }
  }

  async upsertConcepts(userId: number, concepts: GraphNode[], prerequisites: GraphLink[]) {
    this.ensure();
    for (const c of concepts) {
      await this.run(
        'MERGE (c:Concept {userId: $userId, name: $name}) ' +
          'ON CREATE SET c.summary = $summary, c.createdAt = timestamp() ' +
          'ON MATCH SET c.summary = CASE WHEN $summary <> "" THEN $summary ELSE c.summary END',
        { userId, name: c.name, summary: c.summary || '' },
      );
    }
    for (const p of prerequisites) {
      await this.run(
        'MATCH (a:Concept {userId: $userId, name: $from}), (b:Concept {userId: $userId, name: $to}) ' +
          'MERGE (a)-[:REQUIRES]->(b)',
        { userId, from: p.from, to: p.to },
      );
    }
  }

  async getGraph(userId: number): Promise<{ nodes: GraphNode[]; links: GraphLink[] }> {
    this.ensure();
    const nodesRes = await this.run(
      'MATCH (c:Concept {userId: $userId}) RETURN c.name AS name, c.summary AS summary ORDER BY name',
      { userId },
    );
    const linksRes = await this.run(
      'MATCH (a:Concept {userId: $userId})-[:REQUIRES]->(b:Concept {userId: $userId}) ' +
        'RETURN a.name AS from, b.name AS to',
      { userId },
    );
    return {
      nodes: nodesRes.records.map((r) => ({ name: r.get('name'), summary: r.get('summary') || '' })),
      links: linksRes.records.map((r) => ({ from: r.get('from'), to: r.get('to') })),
    };
  }

  async listConceptNames(userId: number): Promise<string[]> {
    this.ensure();
    const res = await this.run('MATCH (c:Concept {userId: $userId}) RETURN c.name AS name ORDER BY name', { userId });
    return res.records.map((r) => r.get('name'));
  }

  async directPrereqs(userId: number, name: string): Promise<string[]> {
    this.ensure();
    const res = await this.run(
      'MATCH (:Concept {userId: $userId, name: $name})-[:REQUIRES]->(p:Concept {userId: $userId}) RETURN p.name AS name',
      { userId, name },
    );
    return res.records.map((r) => r.get('name'));
  }

  /** Full prerequisite closure of `target`, returned with each node's in-subgraph prereqs (for topo sort). */
  async prerequisiteSubgraph(userId: number, target: string) {
    this.ensure();
    const res = await this.run(
      'MATCH (t:Concept {userId: $userId, name: $target}) ' +
        'OPTIONAL MATCH (t)-[:REQUIRES*1..12]->(x:Concept {userId: $userId}) ' +
        'WITH t, collect(DISTINCT x) AS deps ' +
        'WITH deps + t AS nodes ' +
        'UNWIND nodes AS n ' +
        'OPTIONAL MATCH (n)-[:REQUIRES]->(m:Concept {userId: $userId}) WHERE m IN nodes ' +
        'RETURN n.name AS name, n.summary AS summary, collect(m.name) AS prereqs',
      { userId, target },
    );
    return res.records.map((r) => ({
      name: r.get('name') as string,
      summary: (r.get('summary') as string) || '',
      prereqs: (r.get('prereqs') as string[]).filter(Boolean),
    }));
  }

  /** Concepts that block the most downstream topics. */
  async bottlenecks(userId: number, limit = 10) {
    this.ensure();
    const res = await this.run(
      'MATCH (c:Concept {userId: $userId})<-[:REQUIRES*1..8]-(d:Concept {userId: $userId}) ' +
        'RETURN c.name AS name, count(DISTINCT d) AS blocks ORDER BY blocks DESC LIMIT $limit',
      { userId, limit: neo4j.int(limit) },
    );
    return res.records.map((r) => ({ name: r.get('name'), blocks: r.get('blocks').toNumber() }));
  }

  async neighborhood(userId: number, names: string[]) {
    this.ensure();
    if (!names.length) return [];
    const res = await this.run(
      'MATCH (c:Concept {userId: $userId}) WHERE c.name IN $names ' +
        'OPTIONAL MATCH (c)-[:REQUIRES]->(p:Concept {userId: $userId}) ' +
        'OPTIONAL MATCH (d:Concept {userId: $userId})-[:REQUIRES]->(c) ' +
        'RETURN c.name AS name, c.summary AS summary, collect(DISTINCT p.name) AS prereqs, collect(DISTINCT d.name) AS unlocks',
      { userId, names },
    );
    return res.records.map((r) => ({
      name: r.get('name'),
      summary: r.get('summary') || '',
      prereqs: (r.get('prereqs') as string[]).filter(Boolean),
      unlocks: (r.get('unlocks') as string[]).filter(Boolean),
    }));
  }
}
