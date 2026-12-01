import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DirectoryQueryDto } from '../dto/query.dto.js';
import { KbDirectoryService } from '../services/directory.service.js';

@ApiTags('知识中心 - 目录')
@Controller('kb/directory')
export class KbDirectoryController {
  constructor(private readonly service: KbDirectoryService) {}

  @Get('nodes')
  @ApiOperation({ summary: 'D-01 目录树（扁平节点列表）' })
  nodes() {
    return this.service.nodes();
  }

  @Get('tree')
  @ApiOperation({ summary: 'D-01b 按 parentId 构建的层级目录树' })
  tree() {
    return this.service.tree();
  }

  @Get('items')
  @ApiOperation({ summary: 'D-02 目录知识列表' })
  @ApiOkResponse({ description: '传 kind=全部 或不传表示不过滤' })
  items(@Query() query: DirectoryQueryDto) {
    return this.service.items(query);
  }

  @Get('filters')
  @ApiOperation({ summary: 'D-03 类型筛选项' })
  filters() {
    return this.service.filters();
  }
}
