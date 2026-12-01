import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CreateTagDto } from './dto/create-tag.dto.js';
import { TagService } from './tag.service.js';
import { TagArticleListVo, TagItemVo } from './vo/tag.vo.js';

@ApiTags('标签')
@Controller('tag')
export class TagController {
  constructor(private readonly tagService: TagService) {}

  @ApiBearerAuth()
  @ApiCreatedResponse({ type: TagItemVo })
  @UseGuards(AuthGuard('jwt'))
  @Post('create')
  create(@Body() createTagDto: CreateTagDto): Promise<TagItemVo> {
    return this.tagService.create(createTagDto.name);
  }

  @ApiOkResponse({ type: TagItemVo, isArray: true })
  @Get('list')
  findAll(): Promise<TagItemVo[]> {
    return this.tagService.findAll();
  }

  @ApiOkResponse({ type: TagArticleListVo })
  @Get(':id/articles')
  findArticles(
    @Param('id', ParseIntPipe) id: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(10), ParseIntPipe)
    pageSize: number,
  ): Promise<TagArticleListVo> {
    return this.tagService.findArticles(id, page, pageSize);
  }
}
