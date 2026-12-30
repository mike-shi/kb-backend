import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { JwtUser } from '../guards/admin.guard.js';
import { sendDifyFile } from './download-response.js';
import {
  CreateDocumentDto,
  DocumentQueryDto,
  SubmitDocumentDto,
  UpdateDocumentDto,
} from '../dto/document.dto.js';
import type { UploadedFileMeta } from '../services/document.service.js';
import { KbDocumentService } from '../services/document.service.js';

type AuthedRequest = Request & { user: JwtUser };

@ApiTags('知识中心 - 文档')
@ApiBearerAuth()
@Controller('kb/documents')
@UseGuards(AuthGuard('jwt'))
export class KbDocumentController {
  constructor(private readonly service: KbDocumentService) {}

  /** D-11 我的文档列表：普通用户只见自己的，管理员见全部 */
  @Get()
  @ApiOperation({ summary: 'D-11 我的文档列表' })
  list(@Query() query: DocumentQueryDto, @Req() request: AuthedRequest) {
    return this.service.list(request.user, query);
  }

  /** D-12 统计卡：路径必须声明在 :id 之前 */
  @Get('stats')
  @ApiOperation({ summary: 'D-12 文档统计卡' })
  stats(@Req() request: AuthedRequest) {
    return this.service.stats(request.user);
  }

  /** D-14 创建草稿 */
  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'D-14 创建草稿' })
  create(@Body() dto: CreateDocumentDto, @Req() request: AuthedRequest) {
    return this.service.create(dto, request.user);
  }

  /** D-13 文档详情：不存在返回 data: null */
  @Get(':id')
  @ApiOperation({ summary: 'D-13 文档详情' })
  @ApiOkResponse({ description: '不存在时 data 为 null' })
  detail(@Param('id') id: string, @Req() request: AuthedRequest) {
    return this.service.detail(id, request.user);
  }

  /** D-15 更新草稿 */
  @Patch(':id')
  @ApiOperation({ summary: 'D-15 更新草稿（仅 draft/rejected）' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDocumentDto,
    @Req() request: AuthedRequest,
  ) {
    return this.service.update(id, dto, request.user);
  }

  /** D-16 提交审核 */
  @Post(':id/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'D-16 提交审核' })
  submit(
    @Param('id') id: string,
    @Body() dto: SubmitDocumentDto,
    @Req() request: AuthedRequest,
  ) {
    return this.service.submit(id, dto, request.user);
  }

  /** D-17 撤回申请 */
  @Post(':id/withdraw')
  @HttpCode(200)
  @ApiOperation({ summary: 'D-17 撤回申请（仅 pending）' })
  withdraw(@Param('id') id: string, @Req() request: AuthedRequest) {
    return this.service.withdraw(id, request.user);
  }

  /** D-18 版本记录 */
  @Get(':id/versions')
  @ApiOperation({ summary: 'D-18 版本记录' })
  versions(@Param('id') id: string, @Req() request: AuthedRequest) {
    return this.service.versions(id, request.user);
  }

  /** D-19 添加附件（上传到 Dify 知识库 create-by-file） */
  @Post(':id/attachments')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        datasetId: {
          type: 'string',
          description: 'Dify 目标知识库 ID（由前端传入）',
          example: '39747a55-a5b2-4272-9f6f-d21b53f8a2d6',
        },
      },
      required: ['file', 'datasetId'],
    },
  })
  @ApiOperation({ summary: 'D-19 添加附件并导入 Dify 知识库（≤100MB，Dify 默认单文件 15MB）' })
  addAttachment(
    @Param('id') id: string,
    @UploadedFile() file: UploadedFileMeta,
    @Body('datasetId') datasetId: string,
    @Req() request: AuthedRequest,
  ) {
    return this.service.addAttachment(id, file, datasetId, request.user);
  }

  /** Dify 未返回签名 URL 时的附件元信息端点 */
  @Get(':id/attachments/:attachmentId')
  @ApiNotFoundResponse({ description: '附件不存在' })
  @ApiOperation({ summary: '获取附件元信息' })
  getAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Req() request: AuthedRequest,
  ) {
    return this.service.getAttachment(id, attachmentId, request.user);
  }

  /** 下载附件：通过 Dify 知识库文档下载接口返回原始文件二进制流 */
  @Get(':id/attachments/:attachmentId/download')
  @ApiOperation({ summary: '下载附件（Dify 知识库文档下载接口，默认使用附件记录的 datasetId）' })
  @ApiOkResponse({ description: '返回文件二进制流' })
  async downloadAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Query('datasetId') datasetId: string | undefined,
    @Req() request: AuthedRequest,
    @Res() res: Response,
  ): Promise<void> {
    const { file, filename } = await this.service.downloadAttachment(
      id,
      attachmentId,
      request.user,
      datasetId,
    );
    sendDifyFile(res, file, filename);
  }

  /** D-20 移除附件 */
  @Delete(':id/attachments/:attachmentId')
  @ApiOperation({ summary: 'D-20 移除附件' })
  removeAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Req() request: AuthedRequest,
  ) {
    return this.service.removeAttachment(id, attachmentId, request.user);
  }
}
