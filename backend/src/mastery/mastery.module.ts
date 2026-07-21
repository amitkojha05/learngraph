import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Mastery } from '../entities';
import { MasteryService } from './mastery.service';
import { MasteryController } from './mastery.controller';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Mastery])],
  providers: [MasteryService],
  controllers: [MasteryController],
  exports: [MasteryService],
})
export class MasteryModule {}
