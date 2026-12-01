import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ArticleService } from './article.service.js';
import { ListDTO } from './dto/list.dto.js';
import { IdDTO } from './dto/id.dto.js';
import { ArticleCreateDTO } from './dto/article-create.dto.js';
import { ArticleEditDTO } from './dto/article-edit.dto.js';
import { AuthGuard } from '@nestjs/passport';

@Controller('article')
export class ArticleController {
  constructor(private articleService: ArticleService) {}

  @Get('list')
  getMore(@Query() listDto: ListDTO) {
    return this.articleService.getMore(listDto);
  }

  @Get('info')
  getOne(@Query() idDto: IdDTO) {
    return this.articleService.getOne(idDto);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('create')
  create(@Body() articleCreateDto: ArticleCreateDTO) {
    return this.articleService.create(articleCreateDto);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('edit')
  update(@Body() article: ArticleEditDTO) {
    return this.articleService.update(article);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('remove')
  delete(@Body() id: IdDTO) {
    return this.articleService.delete(id);
  }
}
