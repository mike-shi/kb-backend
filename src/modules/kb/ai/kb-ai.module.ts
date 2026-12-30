import { Module } from '@nestjs/common';
import { KbAiController } from './kb-ai.controller.js';
import { KbAiService } from './kb-ai.service.js';
import { DashScopeClient } from './dashscope.client.js';
import { VectorIndexService } from './vector-index.service.js';
import { KbModule } from '../kb.module.js';
import { AdminGuard } from '../guards/admin.guard.js';

@Module({
  imports: [KbModule],
  controllers: [KbAiController],
  providers: [KbAiService, VectorIndexService, DashScopeClient, AdminGuard],
})
export class KbAiModule {}
