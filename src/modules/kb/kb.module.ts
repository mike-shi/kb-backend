import { Module } from '@nestjs/common';
import { KbService } from './kb.service.js';
import { KbController } from './kb.controller.js';

@Module({
  controllers: [KbController],
  providers: [KbService],
})
export class KbModule {}
