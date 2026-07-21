import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index, Unique,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn() id: number;
  @Column({ unique: true }) email: string;
  @Column() passwordHash: string;
  @Column() name: string;
  @CreateDateColumn() createdAt: Date;
}

@Entity('documents')
export class Document {
  @PrimaryGeneratedColumn() id: number;
  @Index() @Column() userId: number;
  @Column() title: string;
  @Column({ default: 'text' }) sourceType: string; // text | markdown | pdf | sample
  @Column({ default: 'processing' }) status: string; // processing | ready | failed
  @Column({ nullable: true, type: 'text' }) error: string | null;
  @Column({ default: 0 }) conceptCount: number;
  @Column({ default: 0 }) chunkCount: number;
  @CreateDateColumn() createdAt: Date;
}

@Entity('chunks')
export class Chunk {
  @PrimaryGeneratedColumn() id: number;
  @Index() @Column() documentId: number;
  @Index() @Column() userId: number;
  @Column('text') content: string;
  @Column('float8', { array: true }) embedding: number[];
}

@Entity('questions')
export class Question {
  @PrimaryGeneratedColumn() id: number;
  @Index() @Column() userId: number;
  @Index() @Column() concept: string;
  @Column({ default: 'medium' }) difficulty: string; // easy | medium | hard | application | interview
  @Column('text') prompt: string;
  @Column('jsonb') options: string[];
  @Column() answerIndex: number;
  @Column('text', { default: '' }) explanation: string;
  @Column({ default: 'mock' }) source: string; // mock | anthropic | openai
  @CreateDateColumn() createdAt: Date;
}

@Entity('attempts')
export class Attempt {
  @PrimaryGeneratedColumn() id: number;
  @Index() @Column() userId: number;
  @Column() questionId: number;
  @Index() @Column() concept: string;
  @Column() correct: boolean;
  @Column({ default: 0 }) timeMs: number;
  @CreateDateColumn() createdAt: Date;
}

@Entity('mastery')
@Unique(['userId', 'concept'])
export class Mastery {
  @PrimaryGeneratedColumn() id: number;
  @Index() @Column() userId: number;
  @Column() concept: string;
  @Column('float', { default: 0 }) score: number; // 0..1
  @Column({ default: 0 }) attempts: number;
  @Column({ default: 0 }) correct: number;
  // SM-2 spaced-repetition state
  @Column('float', { default: 2.5 }) easiness: number;
  @Column('float', { default: 0 }) intervalDays: number;
  @Column({ default: 0 }) reps: number;
  @Column({ type: 'timestamptz', nullable: true }) dueAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) lastAnsweredAt: Date | null;
}

export const ALL_ENTITIES = [User, Document, Chunk, Question, Attempt, Mastery];
