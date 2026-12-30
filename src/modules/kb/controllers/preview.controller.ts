import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { DownloadDto, PreviewQueryDto } from '../dto/query.dto.js';
import type { JwtUser } from '../guards/admin.guard.js';
import { KbPreviewService } from '../services/preview.service.js';
import { sendDifyFile } from './download-response.js';

type AuthedRequest = Request & { user: JwtUser };

@ApiTags('知识中心 - 预览')
@Controller('kb/preview')
export class KbPreviewController {
  constructor(private readonly service: KbPreviewService) {}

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

  /** 下载/导出：代理 Dify GET /v1/files/{file_id}/preview 返回文件二进制流 */
  @Post('download')
  @HttpCode(200)
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: '下载文件（转发至 Dify /v1/files/{file_id}/preview）' })
  @ApiOkResponse({ description: '返回文件二进制流，Content-Type 与附件名由 Dify 文件决定' })
  async download(
    @Body() dto: DownloadDto,
    @Req() request: AuthedRequest,
    @Res() res: Response,
  ): Promise<void> {
    const { file, filename } = await this.service.download(dto, request.user);
    sendDifyFile(res, file, filename);
  }
}
