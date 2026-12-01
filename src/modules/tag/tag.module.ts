import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Article } from '../article/entity/article.entity.js';
import { Tag } from './entity/tag.entity.js';
import { TagController } from './tag.controller.js';
import { TagService } from './tag.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Tag, Article])],
  controllers: [TagController],
  providers: [TagService],
})
export class TagModule {}
