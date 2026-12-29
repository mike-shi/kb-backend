import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SearchQueryDto } from '../dto/query.dto.js';
import { KbSearchService } from '../services/search.service.js';

@ApiTags('知识中心 - 检索')
@Controller('kb/search')
export class KbSearchController {
  constructor(private readonly service: KbSearchService) {}

  @Get('results')
  @ApiOperation({ summary: 'S-01 检索结果（服务端分面过滤/排序/高亮）' })
  @ApiOkResponse({
    description:
      'items 为检索结果，snippet 中的关键词已用 <mark> 高亮；total 无筛选时为占位值 36',
    schema: {
      example: {
        items: [],
        total: 36,
        keyword: '差旅费报销标准',
      },
    },
  })
  results(@Query() query: SearchQueryDto) {
    return this.service.search(query);
  }

  @Get('facets')
  @ApiOperation({ summary: 'S-02 分面筛选定义' })
  facets() {
    return this.service.facets();
  }
}
