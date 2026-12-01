import { Module } from '@nestjs/common';
import { ArticleService } from './article.service.js';
import { ArticleController } from './article.controller.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Article } from './entity/article.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Article]), // 3. 注册 Article 实体的 Repository
  ],
  providers: [ArticleService],
  controllers: [ArticleController],
})
export class ArticleModule {}
