import { Module } from '@nestjs/common';
import { ContentModule } from '../content/content.module';
import { TutorService } from './tutor.service';
import { TutorController } from './tutor.controller';

@Module({ imports: [ContentModule], providers: [TutorService], controllers: [TutorController] })
export class TutorModule {}
