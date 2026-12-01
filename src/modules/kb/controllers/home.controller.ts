import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  LATEST_ITEMS,
  QUICK_LINKS,
  QUICK_QUERIES,
  RECOMMENDATIONS,
} from '../data/kb-mock.data.js';
import { KbHomeService } from '../services/home.service.js';

@ApiTags('知识中心 - 首页')
@Controller('kb/home')
export class KbHomeController {
  constructor(private readonly service: KbHomeService) {}

  @Get('recommendations')
  @ApiOperation({ summary: 'H-01 为你推荐' })
  @ApiOkResponse({ example: RECOMMENDATIONS })
  recommendations() {
    return this.service.recommendations();
  }

  @Get('latest')
  @ApiOperation({ summary: 'H-02 最新发布' })
  @ApiOkResponse({ example: LATEST_ITEMS })
  latest() {
    return this.service.latest();
  }

  @Get('quick-queries')
  @ApiOperation({ summary: 'H-03 热门查询' })
  @ApiOkResponse({ example: QUICK_QUERIES })
  quickQueries() {
    return this.service.quickQueries();
  }

  @Get('quick-links')
  @ApiOperation({ summary: 'H-04 快捷入口' })
  @ApiOkResponse({ example: QUICK_LINKS })
  quickLinks() {
    return this.service.quickLinks();
  }
}
