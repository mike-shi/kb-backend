import { Injectable } from '@nestjs/common';
import { DashScopeClient, type ChatMessage } from './dashscope.client.js';
import { VectorIndexService } from './vector-index.service.js';
import type { AiReference, AskDto, AskResult } from './dto/ask.dto.js';
import type { JwtUser } from '../guards/admin.guard.js';

const NO_MATERIAL_ANSWER = '根据现有资料无法回答该问题。';

@Injectable()
export class KbAiService {
  constructor(
    private readonly dashscope: DashScopeClient,
    private readonly index: VectorIndexService,
  ) {}

  async ask(dto: AskDto, viewer: JwtUser): Promise<AskResult> {
    const question = dto.question.trim();
    if (!question) return { answer: NO_MATERIAL_ANSWER, references: [] };

    await this.index.rebuild();
    const questionVector = await this.dashscope.embed(question);
    const hits = await this.index.search(questionVector, viewer, dto.topK ?? 3);
    const references: AiReference[] = hits.map((hit, i) => ({
      index: i + 1,
      chunkId: hit.chunkId,
      docId: hit.docId,
      title: hit.title,
      version: hit.version,
      clearance: hit.clearance,
      excerpt: hit.text.slice(0, 200),
    }));
    if (references.length === 0) {
      return { answer: NO_MATERIAL_ANSWER, references: [] };
    }

    const answer = await this.dashscope.chat(this.buildMessages(question, references));
    return { answer: answer.trim(), references };
  }

  async reindex(): Promise<{ chunks: number }> {
    return { chunks: await this.index.rebuild() };
  }

  private buildMessages(question: string, references: AiReference[]): ChatMessage[] {
    const material = references
      .map((ref) => `[${ref.index}] 《${ref.title}》（${ref.version}，${ref.clearance}）\n${ref.excerpt}`)
      .join('\n\n');
    return [
      {
        role: 'system',
        content:
          '你是集团知识中心的问答助手。规则：' +
          '1) 仅依据【资料】回答，不要使用资料之外的知识，不要编造；' +
          '2) 在引用处标注 [数字]，数字对应资料编号；' +
          '3) 资料不足以回答时，只回答“根据现有资料无法回答该问题。”；' +
          '4) 用简洁的中文回答。',
      },
      {
        role: 'user',
        content: `【资料】\n${material}\n\n【问题】\n${question}`,
      },
    ];
  }
}
