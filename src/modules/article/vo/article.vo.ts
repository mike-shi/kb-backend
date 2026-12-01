import type { Article } from '../entity/article.entity.js';
import type { Tag } from '../../tag/entity/tag.entity.js';

export interface ArticleTagVo {
  id: number;
  name: string;
}

export interface ArticleViewVo {
  id: number;
  title: string;
  description: string;
  content: string;
  createTime: Date;
  updateTime: Date;
  tags: ArticleTagVo[];
}

export type ArticleSummaryVo = Omit<ArticleViewVo, 'content'>;

export function mapTags(tags: Tag[] = []): ArticleTagVo[] {
  return tags.map((tag) => ({
    id: tag.id,
    name: tag.name,
  }));
}

export function toArticleView(article: Article): ArticleViewVo {
  return {
    id: article.id,
    title: article.title,
    description: article.description,
    content: article.content,
    createTime: article.createTime,
    updateTime: article.updateTime,
    tags: mapTags(article.tags),
  };
}

export function toArticleSummary(article: Article): ArticleSummaryVo {
  const { content: _content, ...summary } = toArticleView(article);
  return summary;
}
