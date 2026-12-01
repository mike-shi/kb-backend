import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { GrantQueryDto } from '../dto/query.dto.js';
import {
  CreateGrantDto,
  SimulateDto,
} from '../dto/write.dto.js';
import { KbPermissionService } from '../services/permission.service.js';

interface JwtUser {
  id: number;
  mobile: string;
  nickname: string;
}

@ApiTags('知识中心 - 权限')
@Controller('kb/permission')
export class KbPermissionController {
  constructor(private readonly service: KbPermissionService) {}

  @Get('scopes')
  @ApiOperation({ summary: 'P-01 授权范围（知识空间）' })
  scopes() {
    return this.service.scopes();
  }

  @Get('grants')
  @ApiOperation({ summary: 'P-02 授权列表' })
  grants(@Query() query: GrantQueryDto) {
    return this.service.grants(query);
  }

  @Post('grants')
  @HttpCode(200)
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiConflictResponse({ description: '同名授权已存在' })
  @ApiOperation({ summary: '新增授权（原型占位场景）' })
  createGrant(@Body() dto: CreateGrantDto, @Req() request: Request) {
    const user = (request as Request & { user: JwtUser }).user;
    return this.service.createGrant(dto, user.nickname);
  }

  @Delete('grants/:name')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiNotFoundResponse({ description: '授权不存在' })
  @ApiOperation({ summary: '收回授权（原型占位场景）' })
  removeGrant(@Param('name') name: string, @Req() request: Request) {
    const user = (request as Request & { user: JwtUser }).user;
    return this.service.removeGrant({ name }, user.nickname);
  }

  @Get('grant-filters')
  @ApiOperation({ summary: 'P-03 授权对象类型筛选' })
  grantFilters() {
    return this.service.grantFilters();
  }

  @Get('rule-dimensions')
  @ApiOperation({ summary: 'P-04 继承与规则维度' })
  ruleDimensions() {
    return this.service.ruleDimensions();
  }

  @Get('rules')
  @ApiOperation({ summary: 'P-05 权限铁律' })
  rules() {
    return this.service.rules();
  }

  @Get('roles')
  @ApiOperation({ summary: 'P-06 角色列表' })
  roles() {
    return this.service.roles();
  }

  @Get('matrix')
  @ApiOperation({ summary: 'P-07 角色能力矩阵' })
  matrix() {
    return this.service.matrix();
  }

  @Get('approvals')
  @ApiOperation({ summary: 'P-08 待审批列表' })
  approvals() {
    return this.service.approvals();
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'P-09 审计日志' })
  auditLogs() {
    return this.service.auditLogs();
  }

  @Post('simulate')
  @HttpCode(200)
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOkResponse({ description: '返回是否允许及命中授权；不泄露无权内容' })
  @ApiOperation({ summary: '权限模拟器（原型占位场景）' })
  simulate(@Body() dto: SimulateDto) {
    return this.service.simulate(dto);
  }
}
