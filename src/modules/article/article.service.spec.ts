import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ArticleService } from './article.service.js';
import { Article } from './entity/article.entity.js';
import { Tag } from '../tag/entity/tag.entity.js';

const createArticle = (tags: Tag[] = []): Article => ({
  id: 1,
  title: '文章标题',
  description: '文章描述',
  content: '文章内容',
  createTime: new Date('2026-01-01T00:00:00Z'),
  updateTime: new Date('2026-01-01T00:00:00Z'),
  isDelete: false,
  version: 1,
  tags,
});

describe('ArticleService', () => {
  const articleRepository = {
    createQueryBuilder: vi.fn(),
    create: vi.fn(),
    save: vi.fn(),
    update: vi.fn(),
    manager: {
      getRepository: vi.fn(),
      transaction: vi.fn(),
    },
  };
  let service: ArticleService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ArticleService,
        {
          provide: getRepositoryToken(Article),
          useValue: articleRepository,
        },
      ],
    }).compile();

    service = module.get<ArticleService>(ArticleService);
  });

  it('returns tags when reading an article', async () => {
    const queryBuilder = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getOne: vi
        .fn()
        .mockResolvedValue(
          createArticle([
            { id: 1, name: 'NestJS', articles: [] } as Tag,
            { id: 2, name: 'TypeORM', articles: [] } as Tag,
          ]),
        ),
    };
    articleRepository.createQueryBuilder.mockReturnValue(queryBuilder);

    const result = await service.getOne({ id: 1 });

    expect(result.info.tags).toEqual([
      { id: 1, name: 'NestJS' },
      { id: 2, name: 'TypeORM' },
    ]);
  });

  it('throws when the article does not exist', async () => {
    const queryBuilder = {
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(null),
    };
    articleRepository.createQueryBuilder.mockReturnValue(queryBuilder);

    await expect(service.getOne({ id: 999 })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('creates an article with tags', async () => {
    const tags = [{ id: 1, name: 'NestJS', articles: [] } as Tag];
    const tagRepository = {
      findBy: vi.fn().mockResolvedValue(tags),
    };
    articleRepository.manager.getRepository.mockReturnValue(tagRepository);
    articleRepository.create.mockImplementation((value) => value);
    articleRepository.save.mockImplementation(async (value) => ({
      ...value,
      ...createArticle(tags),
    }));

    const result = await service.create({
      title: '文章标题',
      description: '文章描述',
      content: '文章内容',
      tagIds: [1],
    });

    expect(tagRepository.findBy).toHaveBeenCalledOnce();
    expect(result.tags).toEqual([{ id: 1, name: 'NestJS' }]);
    expect(result).not.toHaveProperty('isDelete');
    expect(result).not.toHaveProperty('version');
  });

  it('rejects article writes containing an unknown tag', async () => {
    articleRepository.manager.getRepository.mockReturnValue({
      findBy: vi.fn().mockResolvedValue([]),
    });

    await expect(
      service.create({
        title: '文章标题',
        description: '文章描述',
        content: '文章内容',
        tagIds: [999],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('persists article fields and replaces its tag relations', async () => {
    const tags = [{ id: 2, name: '数据库', articles: [] } as Tag];
    const transactionArticleRepository = {
      update: vi.fn().mockResolvedValue({ affected: 1 }),
      existsBy: vi.fn(),
      findOne: vi.fn().mockResolvedValue(createArticle(tags)),
    };
    const transactionTagRepository = {
      findBy: vi.fn().mockResolvedValue(tags),
    };
    const relationBuilder = {
      of: vi.fn().mockReturnThis(),
      set: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined),
    };
    const manager = {
      getRepository: vi.fn((entity) =>
        entity === Article
          ? transactionArticleRepository
          : transactionTagRepository,
      ),
      createQueryBuilder: vi.fn(() => ({
        relation: vi.fn(() => relationBuilder),
      })),
    };
    articleRepository.manager.transaction.mockImplementation((callback) =>
      callback(manager),
    );

    const result = await service.update({
      id: 1,
      title: '新标题',
      tagIds: [2],
    });

    expect(transactionArticleRepository.update).toHaveBeenCalledWith(
      { id: 1, isDelete: false },
      { title: '新标题' },
    );
    expect(relationBuilder.set).toHaveBeenCalledWith(tags);
    expect(result.tags).toEqual([{ id: 2, name: '数据库' }]);
  });

  it('clears every tag when tagIds is an empty array', async () => {
    const currentTags = [{ id: 1, name: '旧标签', articles: [] } as Tag];
    const transactionArticleRepository = {
      update: vi.fn(),
      existsBy: vi.fn().mockResolvedValue(true),
      findOne: vi
        .fn()
        .mockResolvedValueOnce(createArticle(currentTags))
        .mockResolvedValueOnce(createArticle()),
    };
    const relationBuilder = {
      of: vi.fn().mockReturnThis(),
      set: vi.fn(),
      remove: vi.fn().mockResolvedValue(undefined),
    };
    const manager = {
      getRepository: vi.fn(() => transactionArticleRepository),
      createQueryBuilder: vi.fn(() => ({
        relation: vi.fn(() => relationBuilder),
      })),
    };
    articleRepository.manager.transaction.mockImplementation((callback) =>
      callback(manager),
    );

    const result = await service.update({ id: 1, tagIds: [] });

    expect(relationBuilder.remove).toHaveBeenCalledWith(currentTags);
    expect(relationBuilder.set).not.toHaveBeenCalled();
    expect(result.tags).toEqual([]);
  });
});
