import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter } from 'events';
import { Consumer, Kafka, Producer } from 'kafkajs';

export type LearningEventType =
  | 'SessionStarted'
  | 'DocumentIngested'
  | 'QuestionGenerated'
  | 'QuestionAnswered'
  | 'HintRequested'
  | 'ConceptMastered'
  | 'ConceptForgotten'
  | 'TutorAsked';

export interface LearningEvent {
  type: LearningEventType;
  userId: number;
  payload: Record<string, any>;
  ts: string;
}

export const TOPIC = 'learning.events';

/**
 * Event backbone. driver=kafka publishes to the `learning.events` topic and consumes it in the
 * `mastery-engine` group; driver=memory keeps the same contract on an in-process EventEmitter so the
 * whole app runs with zero infrastructure (used for infra-lite dev and free-tier deployments).
 */
@Injectable()
export class EventBusService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(EventBusService.name);
  private emitter = new EventEmitter();
  private kafka?: Kafka;
  private producer?: Producer;
  private consumer?: Consumer;
  driver: 'kafka' | 'memory';
  private handlers: ((e: LearningEvent) => Promise<void>)[] = [];

  constructor(private cfg: ConfigService) {
    this.driver = (cfg.get('EVENTS_DRIVER') || 'memory') === 'kafka' ? 'kafka' : 'memory';
  }

  async onModuleInit() {
    if (this.driver === 'kafka') {
      try {
        this.kafka = new Kafka({
          clientId: 'learngraph-backend',
          brokers: (this.cfg.get('KAFKA_BROKERS') || 'localhost:9092').split(','),
          retry: { retries: 3 },
        });
        this.producer = this.kafka.producer();
        await this.producer.connect();
        this.consumer = this.kafka.consumer({ groupId: 'mastery-engine' });
        await this.consumer.connect();
        await this.consumer.subscribe({ topic: TOPIC, fromBeginning: false });
        await this.consumer.run({
          eachMessage: async ({ message }) => {
            if (!message.value) return;
            const evt = JSON.parse(message.value.toString()) as LearningEvent;
            await this.dispatch(evt);
          },
        });
        this.log.log(`Kafka event bus ready (topic=${TOPIC}, group=mastery-engine)`);
        return;
      } catch (e) {
        this.log.error(`Kafka unavailable, falling back to in-memory bus (${e})`);
        this.driver = 'memory';
      }
    }
    this.emitter.on(TOPIC, (evt: LearningEvent) => void this.dispatch(evt));
    this.log.log('In-memory event bus ready');
  }

  async onModuleDestroy() {
    await this.producer?.disconnect().catch(() => undefined);
    await this.consumer?.disconnect().catch(() => undefined);
  }

  subscribe(handler: (e: LearningEvent) => Promise<void>) {
    this.handlers.push(handler);
  }

  private async dispatch(evt: LearningEvent) {
    for (const h of this.handlers) {
      try { await h(evt); } catch (e) { this.log.error(`Event handler failed for ${evt.type}: ${e}`); }
    }
  }

  async publish(type: LearningEventType, userId: number, payload: Record<string, any> = {}) {
    const evt: LearningEvent = { type, userId, payload, ts: new Date().toISOString() };
    if (this.driver === 'kafka' && this.producer) {
      await this.producer.send({
        topic: TOPIC,
        messages: [{ key: String(userId), value: JSON.stringify(evt) }],
      });
    } else {
      this.emitter.emit(TOPIC, evt);
    }
    return evt;
  }
}
