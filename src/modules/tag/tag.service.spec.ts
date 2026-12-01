import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Article } from '../article/entity/article.entity.js';
import { Tag } from './entity/tag.entity.js';
import { TagService } from './tag.service.js';

describe('TagService', () => {
  const tagRepository = {
    create: vi.fn(),
    save: vi.fn(),
    findOneBy: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const articleRepository = {
    createQueryBuilder: vi.fn(),
  };
  let service: TagService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TagService,
        {
          provide: getRepositoryToken(Tag),
          useValue: tagRepository,
        },
        {
          provide: getRepositoryToken(Article),
          useValue: articleRepository,
        },
      ],
    }).compile();

    service = module.get<TagService>(TagService);
  });

  it('finds articles by tag and includes every tag on each article', async () => {
    const tag = { id: 1, name: 'NestJS' } as Tag;
    const article = {
      id: 10,
      title: 'NestJS 标签',
      description: '文章简介',
      createTime: new Date('2026-01-01T00:00:00Z'),
      updateTime: new Date('2026-01-01T00:00:00Z'),
      tags: [
        { id: 1, name: 'NestJS' },
        { id: 2, name: 'TypeORM' },
      ],
    } as Article;
    tagRepository.findOneBy.mockResolvedValue(tag);
    const queryBuilder = {
      innerJoin: vi.fn().mockReturnThis(),
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      distinct: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([[article], 1]),
    };
    articleRepository.createQueryBuilder.mockReturnValue(queryBuilder);

    const result = await service.findArticles(1, 1, 10);

    expect(result.total).toBe(1);
    expect(result.tag).toEqual({
      id: 1,
      name: 'NestJS',
      articleCount: 1,
    });
    expect(result.items[0].tags).toEqual([
      { id: 1, name: 'NestJS' },
      { id: 2, name: 'TypeORM' },
    ]);
    expect(result.items[0]).not.toHaveProperty('content');
  });

  it('throws when the tag does not exist', async () => {
    tagRepository.findOneBy.mockResolvedValue(null);

    await expect(service.findArticles(999, 1, 10)).rejects.toThrow(
      NotFoundException,
    );
    expect(articleRepository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('validates pagination before querying', async () => {
    await expect(service.findArticles(1, 0, 10)).rejects.toThrow(
      BadRequestException,
    );
    expect(tagRepository.findOneBy).not.toHaveBeenCalled();
  });

  it('normalizes a tag name before saving it', async () => {
    tagRepository.create.mockImplementation((value) => value);
    tagRepository.save.mockImplementation(async (value) => ({
      ...value,
      id: 1,
    }));

    const result = await service.create('  NestJS  ');

    expect(tagRepository.create).toHaveBeenCalledWith({ name: 'NestJS' });
    expect(result).toEqual({
      id: 1,
      name: 'NestJS',
      articleCount: 0,
    });
  });
});
