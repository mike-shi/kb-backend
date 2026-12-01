import { Injectable } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import {
  PREVIEW_CONTENT,
  PREVIEW_META,
  RELATED_ITEMS,
  SEARCH_RESULTS,
  DIRECTORY_ITEMS,
} from '../data/kb-mock.data.js';

@Injectable()
export class KbPreviewService {
  constructor(private readonly store: KbStore) {}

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

  download(token: string): { title: string; expires: boolean } | null {
    const data = this.store.verifyDownloadToken(token);
    if (!data) return { title: '', expires: true };
    return { title: data.title, expires: false };
  }

  /** 判断标题是否在可见的知识范围内，用于下载前校验 */
  isKnown(title: string): boolean {
    return (
      SEARCH_RESULTS.some((item) => item.title === title) ||
      DIRECTORY_ITEMS.some((item) => item.title === title)
    );
  }
}
