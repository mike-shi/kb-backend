import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { GrantQueryDto, PaginationDto } from '../dto/query.dto.js';
import { ImportMembersDto, UpdateOrgDto } from '../dto/write.dto.js';
import { KbOrganizationService } from '../services/organization.service.js';

interface JwtUser {
  id: number;
  mobile: string;
  nickname: string;
}

@ApiTags('知识中心 - 组织')
@Controller('kb/organization')
export class KbOrganizationController {
  constructor(private readonly service: KbOrganizationService) {}

  @Get('nodes')
  @ApiOperation({ summary: 'O-01 组织树' })
  nodes() {
    return this.service.nodes();
  }

  @Get('members')
  @ApiOperation({ summary: 'O-02 组织成员（支持 q 关键词与分页）' })
  members(@Query() query: GrantQueryDto & PaginationDto) {
    return this.service.members(query);
  }

  @Get('metrics')
  @ApiOperation({ summary: 'O-03 组织指标卡' })
  metrics() {
    return this.service.metrics();
  }

  @Post('sync')
  @HttpCode(200)
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: '组织同步（原型占位场景）' })
  sync(@Req() request: Request) {
    const user = (request as Request & { user: JwtUser }).user;
    return this.service.sync(user.nickname);
  }

  @Patch('nodes/:code')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiNotFoundResponse({ description: '组织节点不存在' })
  @ApiOperation({ summary: '组织编辑（原型占位场景）' })
  update(@Param('code') code: string, @Body() dto: UpdateOrgDto, @Req() request: Request) {
    const user = (request as Request & { user: JwtUser }).user;
    return this.service.update(code, dto, user.nickname);
  }

  @Post('members/import')
  @HttpCode(200)
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: '组织成员导入（原型占位场景）' })
  import(@Body() dto: ImportMembersDto, @Req() request: Request) {
    const user = (request as Request & { user: JwtUser }).user;
    return this.service.import(dto, user.nickname);
  }
}
