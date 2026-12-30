import { BadRequestException, Injectable } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import {
  PREVIEW_CONTENT,
  PREVIEW_META,
  RELATED_ITEMS,
  SEARCH_RESULTS,
  DIRECTORY_ITEMS,
} from '../data/kb-mock.data.js';
import type { DownloadDto } from '../dto/query.dto.js';
import type { JwtUser } from '../guards/admin.guard.js';
import {
  DifyFileClient,
  type DifyDownloadedFile,
} from './dify-file.client.js';

@Injectable()
export class KbPreviewService {
  constructor(
    private readonly store: KbStore,
    private readonly dify: DifyFileClient,
  ) {}

  meta() {
    return PREVIEW_META;
  }

  related() {
    return RELATED_ITEMS;
  }

  /** 原型正文按标题是否含「差旅」切换两套分支 */
  content(title?: string): string[] {
    if (title?.includes('差旅')) return PREVIEW_CONTENT['差旅'];
    return PREVIEW_CONTENT.default;
  }

  /** 通过 Dify 知识库文档下载接口获取原始文件，不再签发本地下载凭证 */
  async download(
    dto: DownloadDto,
    viewer: JwtUser,
  ): Promise<{ file: DifyDownloadedFile; filename: string }> {
    let fileId = dto.fileId;
    let filename = dto.title ?? '';
    let datasetId = dto.datasetId;

    if (!fileId) {
      if (!dto.title) {
        throw new BadRequestException('请提供 fileId 或 title');
      }
      const found = this.store.findDifyFileByTitle(
        dto.title,
        viewer.nickname,
        viewer.role === 'admin',
      );
      if (!found) {
        throw new BadRequestException(
          '未找到该知识对应的 Dify 知识库文档，请传入 fileId 或先上传文件',
        );
      }
      fileId = found.fileId;
      filename = found.name;
      datasetId = datasetId || found.datasetId;
    }

    if (!datasetId) {
      throw new BadRequestException('缺少知识库 ID（datasetId），请由前端传入');
    }
    const file = await this.dify.downloadDocument(datasetId, fileId);
    return { file, filename: filename || `${fileId}.bin` };
  }

  /** 判断标题是否在可见的知识范围内，用于下载前校验 */
  isKnown(title: string): boolean {
    return (
      SEARCH_RESULTS.some((item) => item.title === title) ||
      DIRECTORY_ITEMS.some((item) => item.title === title)
    );
  }
}
