import {
  BadRequestException,
  Body,
  Controller,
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
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { KbStore } from '../data/kb-store.js';
import { PreviewQueryDto } from '../dto/query.dto.js';
import { KbPreviewService } from '../services/preview.service.js';

interface JwtUser {
  id: number;
  mobile: string;
  nickname: string;
}

@ApiTags('知识中心 - 预览')
@Controller('kb/preview')
export class KbPreviewController {
  constructor(
    private readonly service: KbPreviewService,
    private readonly store: KbStore,
  ) {}

  @Get('meta')
  @ApiOperation({ summary: 'V-01 知识元信息' })
  @ApiOkResponse({ description: '返回责任部门、密级、版本等属性列表' })
  meta() {
    return this.service.meta();
  }

  @Get('related')
  @ApiOperation({ summary: 'V-02 相关知识' })
  related() {
    return this.service.related();
  }

  @Get('content')
  @ApiOperation({ summary: 'V-01b 知识正文（原型内联模板的服务化）' })
  content(@Query() query: PreviewQueryDto) {
    return this.service.content(query.title);
  }

  @Post('download')
  @HttpCode(200)
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: '申请下载凭证，URL 5 分钟内有效' })
  @ApiOkResponse({ description: '返回短时签发的下载 URL，客户端须用同域 /api 前缀访问' })
  download(@Body() body: PreviewQueryDto, @Req() request: Request) {
    const title = body.title ?? '集团差旅费用管理办法（2026 版）';
    if (!this.service.isKnown(title)) {
      throw new BadRequestException('知识不存在或不可见');
    }
    const user = (request as Request & { user: JwtUser }).user;
    return this.store.signDownloadUrl(title, user.mobile);
  }

  @Get('download/:token')
  @ApiOperation({ summary: '校验下载凭证' })
  verify(@Param('token') token: string) {
    const result = this.service.download(token);
    if (!result || result.expires) {
      throw new BadRequestException('下载凭证无效或已过期');
    }
    return result;
  }
}
