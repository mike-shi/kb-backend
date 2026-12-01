import { Injectable } from '@nestjs/common';
import {
  FACETS,
  SEARCH_RESULTS,
  type Facet,
  type SearchResult,
} from '../data/kb-mock.data.js';
import type { SearchQueryDto } from '../dto/query.dto.js';

export interface SearchResponse {
  items: SearchResult[];
  total: number;
  keyword: string;
}

const EMPTY_KEYWORD_PATTERN = /不存在|无结果|不可见/;

@Injectable()
export class KbSearchService {
  facets(): Facet[] {
    return FACETS;
  }

  search(query: SearchQueryDto): SearchResponse {
    const keyword = query.q ?? '差旅费报销标准';

    if (EMPTY_KEYWORD_PATTERN.test(keyword)) {
      return { items: [], total: 0, keyword };
    }

    let items = SEARCH_RESULTS.filter((item) => {
      if (query.kind?.length && !query.kind.includes(item.kind)) return false;
      if (query.source?.length && !query.source.includes(item.source)) return false;
      if (query.clearance?.length && !query.clearance.includes(item.clearance)) {
        return false;
      }
      return true;
    });

    switch (query.sort) {
      case 'updated':
        items = [...items].sort((a, b) => compareDate(b.updated, a.updated));
        break;
      case 'authority':
        items = [...items].sort((a, b) =>
          a.authority.localeCompare(b.authority, 'zh-CN'),
        );
        break;
      default:
        break;
    }

    const hasFilter = Boolean(
      query.kind?.length || query.source?.length || query.clearance?.length,
    );

    return {
      // 契约约定：无筛选时结果计数用原型占位值 36，有筛选时返回实际条数
      total: hasFilter ? items.length : 36,
      items: items.map((item) => ({
        ...item,
        snippet: highlight(item.snippet, keyword),
      })),
      keyword,
    };
  }
}

/** 从「更新于 2026-09-20」这类描述里提取日期用于比较 */
function compareDate(a: string, b: string): number {
  const extract = (text: string): number => {
    const match = text.match(/\d{4}-\d{2}-\d{2}/);
    return match ? Date.parse(match[0]) : 0;
  };
  return extract(a) - extract(b);
}

/** 先做 HTML 转义再包裹 <mark>，避免把知识正文当 HTML 注入 */
function highlight(snippet: string, keyword: string): string {
  const escaped = escapeHtml(snippet);
  if (!keyword) return escaped;
  const escapedKeyword = escapeHtml(keyword);
  return escapedKeyword
    ? escaped.split(escapedKeyword).join(`<mark>${escapedKeyword}</mark>`)
    : escaped;
}

function escapeHtml(text: string): string {
  const entities: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  };
  return text.replace(/[&<>"']/g, (char) => entities[char]);
}
