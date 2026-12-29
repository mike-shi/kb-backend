import { Injectable } from '@nestjs/common';
import { DashScopeClient } from './dashscope.client.js';
import {
  chunkDocument,
  cosineSimilarity,
  type DocChunk,
} from './text-chunker.js';
import { KbStore } from '../data/kb-store.js';
import type { JwtUser } from '../guards/admin.guard.js';

interface IndexedChunk extends DocChunk {
  vector: number[];
}

export interface RetrievalHit {
  chunkId: string;
  docId: string;
  title: string;
  version: string;
  clearance: string;
  owner: string;
  text: string;
  score: number;
}

/** 进程内向量索引。原型阶段够用；换生产向量库只需替换本 provider。 */
@Injectable()
export class VectorIndexService {
  private chunks: IndexedChunk[] = [];
  private building: Promise<void> | null = null;
  private builtKey = '';

  constructor(
    private readonly store: KbStore,
    private readonly dashscope: DashScopeClient,
  ) {}

  /** 按当前已发布文档重建索引；并发调用共享同一次构建 */
  async rebuild(): Promise<number> {
    const published = this.store
      .getDocuments('__admin__', true)
      .filter((doc) => doc.status === 'published');
    const key = published
      .map((doc) => `${doc.id}:${doc.publishedVersion ?? doc.baseVersion}:${doc.updatedAt}`)
      .join('|');
    if (this.building) await this.building;
    if (key === this.builtKey) return this.chunks.length;

    this.building = this.build(published);
    try {
      await this.building;
      this.builtKey = key;
      return this.chunks.length;
    } finally {
      this.building = null;
    }
  }

  get size(): number {
    return this.chunks.length;
  }

  /** 权限过滤后的 TopK 检索：先按可见文档收窄，再算相似度 */
  async search(
    questionVector: number[],
    viewer: JwtUser,
    topK: number,
  ): Promise<RetrievalHit[]> {
    const visible = this.store.getDocuments(viewer.nickname, viewer.role === 'admin');
    const visibleIds = new Set(visible.filter((doc) => doc.status === 'published').map((doc) => doc.id));
    if (visibleIds.size === 0) return [];
    return this.chunks
      .filter((chunk) => visibleIds.has(chunk.docId))
      .map((chunk) => ({ ...chunk, score: cosineSimilarity(questionVector, chunk.vector) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map(({ vector: _vector, ...hit }) => hit);
  }

  private async build(
    docs: ReturnType<KbStore['getDocuments']>,
  ): Promise<void> {
    const chunks = docs.flatMap((doc) => chunkDocument(doc));
    if (chunks.length === 0) {
      this.chunks = [];
      return;
    }
    const vectors = await this.dashscope.embedBatch(chunks.map((chunk) => chunk.text));
    this.chunks = chunks.map((chunk, index) => ({
      ...chunk,
      vector: vectors[index] ?? [],
    }));
  }
}
