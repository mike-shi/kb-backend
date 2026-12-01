import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Article } from '../article/entity/article.entity.js';
import {
  toArticleSummary,
  type ArticleSummaryVo,
} from '../article/vo/article.vo.js';
import { Tag } from './entity/tag.entity.js';
import type { TagArticleListVo, TagItemVo } from './vo/tag.vo.js';

@Injectable()
export class TagService {
  constructor(
    @InjectRepository(Tag)
    private readonly tagRepository: Repository<Tag>,

    @InjectRepository(Article)
    private readonly articleRepository: Repository<Article>,
  ) {}

  async create(name: string): Promise<TagItemVo> {
    const normalizedName = name.trim();
    if (!normalizedName) {
      throw new BadRequestException('标签名称不能为空');
    }

    const tag = this.tagRepository.create({ name: normalizedName });

    try {
      const savedTag = await this.tagRepository.save(tag);
      return this.toTagItem(savedTag, 0);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (
          error as QueryFailedError & {
            driverError?: { code?: string };
          }
        ).driverError?.code === 'ER_DUP_ENTRY'
      ) {
        throw new ConflictException('标签名称已存在');
      }
      throw error;
    }
  }

  async findAll(): Promise<TagItemVo[]> {
    const rows = await this.tagRepository
      .createQueryBuilder('tag')
      .leftJoin('tag.articles', 'article', 'article.isDelete = :isDelete', {
        isDelete: false,
      })
      .select('tag.id', 'id')
      .addSelect('tag.name', 'name')
      .addSelect('COUNT(article.id)', 'articleCount')
      .groupBy('tag.id')
      .addGroupBy('tag.name')
      .orderBy('tag.id', 'ASC')
      .getRawMany<{
        id: number | string;
        name: string;
        articleCount: number | string;
      }>();

    return rows.map((tag) => ({
      id: Number(tag.id),
      name: tag.name,
      articleCount: Number(tag.articleCount),
    }));
  }

  async findArticles(
    tagId: number,
    page: number,
    pageSize: number,
  ): Promise<TagArticleListVo> {
    if (page < 1) {
      throw new BadRequestException('page 不能小于 1');
    }
    if (pageSize < 1 || pageSize > 100) {
      throw new BadRequestException('pageSize 必须在 1 到 100 之间');
    }

    const tag = await this.tagRepository.findOneBy({ id: tagId });
    if (!tag) {
      throw new NotFoundException('标签不存在');
    }

    const [articles, total] = await this.articleRepository
      .createQueryBuilder('article')
      .innerJoin('article.tags', 'filterTag', 'filterTag.id = :tagId', {
        tagId,
      })
      .leftJoinAndSelect('article.tags', 'tag')
      .select([
        'article.id',
        'article.title',
        'article.description',
        'article.createTime',
        'article.updateTime',
        'tag.id',
        'tag.name',
      ])
      .where('article.isDelete = :isDelete', { isDelete: false })
      .orderBy('article.id', 'DESC')
      .distinct(true)
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    const items: ArticleSummaryVo[] = articles.map((article) =>
      toArticleSummary(article),
    );

    return {
      tag: this.toTagItem(tag, total),
      total,
      page,
      pageSize,
      items,
    };
  }

  private toTagItem(tag: Tag, articleCount = 0): TagItemVo {
    return {
      id: tag.id,
      name: tag.name,
      articleCount,
    };
  }
}
