import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import type { JwtUser } from '../guards/admin.guard.js';
import { AdminGuard } from '../guards/admin.guard.js';
import { AskDto, type AskResult } from './dto/ask.dto.js';
import { KbAiService } from './kb-ai.service.js';

type AuthedRequest = Request & { user: JwtUser };

@ApiTags('知识中心 - AI 问答')
@ApiBearerAuth()
@Controller('kb/ai')
@UseGuards(AuthGuard('jwt'))
export class KbAiController {
  constructor(private readonly service: KbAiService) {}

  @Post('ask')
  @HttpCode(200)
  @ApiOperation({ summary: '基于知识库提问，返回带引用的答案' })
  @ApiOkResponse({ description: '{ answer, references }' })
  ask(@Body() dto: AskDto, @Req() request: AuthedRequest): Promise<AskResult> {
    return this.service.ask(dto, request.user);
  }

  @Post('reindex')
  @HttpCode(200)
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: '重建向量索引（管理员）' })
  @ApiForbiddenResponse({ description: '需要管理员权限' })
  reindex(): Promise<{ chunks: number }> {
    return this.service.reindex();
  }
}
