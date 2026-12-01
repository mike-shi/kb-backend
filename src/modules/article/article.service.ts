import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Tag } from '../tag/entity/tag.entity.js';
import { ArticleCreateDTO } from './dto/article-create.dto.js';
import { ArticleEditDTO } from './dto/article-edit.dto.js';
import { IdDTO } from './dto/id.dto.js';
import { ListDTO } from './dto/list.dto.js';
import { Article } from './entity/article.entity.js';
import { toArticleSummary, toArticleView } from './vo/article.vo.js';

@Injectable()
export class ArticleService {
  constructor(
    @InjectRepository(Article)
    private readonly articleRepository: Repository<Article>,
  ) {}

  async getMore(listDto: ListDTO) {
    const { page = 1, pageSize = 10 } = listDto;
    const articles = await this.articleRepository
      .createQueryBuilder('article')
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
      .getMany();

    return articles.map((article) => toArticleSummary(article));
  }

  async getOne(idDto: IdDTO) {
    const article = await this.articleRepository
      .createQueryBuilder('article')
      .leftJoinAndSelect('article.tags', 'tag')
      .where('article.id = :id', { id: idDto.id })
      .andWhere('article.isDelete = :isDelete', { isDelete: false })
      .getOne();

    if (!article) {
      throw new NotFoundException('找不到文章');
    }

    return {
      info: toArticleView(article),
    };
  }

  async create(articleDto: ArticleCreateDTO) {
    const tags = await this.loadTags(articleDto.tagIds ?? []);
    const article = this.articleRepository.create({
      title: articleDto.title,
      description: articleDto.description,
      content: articleDto.content,
      tags,
    });
    const savedArticle = await this.articleRepository.save(article);
    return toArticleView(savedArticle);
  }

  async update(articleDto: ArticleEditDTO) {
    const changes: Partial<Pick<Article, 'title' | 'description' | 'content'>> =
      {};
    if (articleDto.title !== undefined) changes.title = articleDto.title;
    if (articleDto.description !== undefined) {
      changes.description = articleDto.description;
    }
    if (articleDto.content !== undefined) changes.content = articleDto.content;

    const tagIds =
      articleDto.tagIds === undefined
        ? undefined
        : [...new Set(articleDto.tagIds)];

    return this.articleRepository.manager.transaction(async (manager) => {
      const articleRepository = manager.getRepository(Article);

      if (Object.keys(changes).length > 0) {
        const updateResult = await articleRepository.update(
          { id: articleDto.id, isDelete: false },
          changes,
        );
        if (
          !updateResult.affected &&
          !(await articleRepository.existsBy({
            id: articleDto.id,
            isDelete: false,
          }))
        ) {
          throw new NotFoundException('找不到文章');
        }
      } else if (
        !(await articleRepository.existsBy({
          id: articleDto.id,
          isDelete: false,
        }))
      ) {
        throw new NotFoundException('找不到文章');
      }

      if (tagIds !== undefined) {
        const tags =
          tagIds.length === 0
            ? []
            : await manager.getRepository(Tag).findBy({
                id: In(tagIds),
              });
        if (tags.length !== tagIds.length) {
          throw new BadRequestException('包含不存在的标签');
        }

        const relationBuilder = manager
          .createQueryBuilder()
          .relation(Article, 'tags')
          .of(articleDto.id);
        if (tags.length === 0) {
          const currentArticle = await articleRepository.findOne({
            where: { id: articleDto.id, isDelete: false },
            relations: { tags: true },
          });
          if (currentArticle?.tags.length) {
            await relationBuilder.remove(currentArticle.tags);
          }
        } else {
          await relationBuilder.set(tags);
        }
      }

      const updatedArticle = await articleRepository.findOne({
        where: { id: articleDto.id, isDelete: false },
        relations: { tags: true },
      });
      if (!updatedArticle) {
        throw new NotFoundException('找不到文章');
      }

      return toArticleView(updatedArticle);
    });
  }

  async delete(idDto: IdDTO) {
    const result = await this.articleRepository.update(
      { id: idDto.id, isDelete: false },
      { isDelete: true },
    );
    if (!result.affected) {
      throw new NotFoundException('找不到文章');
    }
    return { id: idDto.id };
  }

  private async loadTags(tagIds: number[]): Promise<Tag[]> {
    const uniqueTagIds = [...new Set(tagIds)];
    if (uniqueTagIds.length === 0) {
      return [];
    }

    const tags = await this.articleRepository.manager
      .getRepository(Tag)
      .findBy({ id: In(uniqueTagIds) });
    if (tags.length !== uniqueTagIds.length) {
      throw new BadRequestException('包含不存在的标签');
    }
    return tags;
  }
}
