import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export const KB_CLEARANCES = ['公开', '内部', '机密'] as const;
export const KB_DOC_STATUSES = ['draft', 'pending', 'published', 'rejected'] as const;
export const KB_ATTACHMENT_EXTS = ['PDF', 'DOC', 'DOCX', 'MD', 'XLS', 'XLSX'] as const;
export const KB_MAX_ATTACHMENT_MB = 100;

export class DocumentQueryDto {
  @ApiPropertyOptional({ enum: KB_DOC_STATUSES, description: '文档状态' })
  @IsOptional()
  @IsIn(KB_DOC_STATUSES)
  status?: (typeof KB_DOC_STATUSES)[number];

  @ApiPropertyOptional({ description: '标题关键字' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: '分类' })
  @IsOptional()
  @IsString()
  category?: string;
}

export class AttachmentDto {
  @ApiProperty({ description: '文件名', example: '附录A.pdf' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ enum: KB_ATTACHMENT_EXTS, description: '扩展名（大写）' })
  @IsIn(KB_ATTACHMENT_EXTS)
  ext: string;

  @ApiProperty({ description: '大小（MB）', example: 1.8 })
  @IsNumber()
  @Min(0)
  @Max(KB_MAX_ATTACHMENT_MB)
  sizeMB: number;

  @ApiProperty({ description: '附件版本', example: 'v1' })
  @IsString()
  version: string;

  @ApiPropertyOptional({ description: 'Dify 知识库文档 id，有此字段才支持下载', example: 'a8e0e5b5-78c6-4130-a5ce-25feb0e0b4ac' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]+$/)
  difyFileId?: string;

  @ApiPropertyOptional({ description: 'Dify 知识库 id（上传时由前端传入）' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]+$/)
  difyDatasetId?: string;

  @ApiPropertyOptional({ description: 'Dify 签发的短时下载 URL' })
  @IsOptional()
  @IsString()
  sourceUrl?: string;
}

export class CreateDocumentDto {
  @ApiProperty({ description: '标题' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ description: '分类', example: '制度规范' })
  @IsString()
  @IsNotEmpty()
  category: string;

  @ApiProperty({ enum: KB_CLEARANCES, description: '密级' })
  @IsIn(KB_CLEARANCES)
  clearance: (typeof KB_CLEARANCES)[number];

  @ApiPropertyOptional({ type: [String], description: '标签' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({ description: '摘要' })
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiProperty({ description: '富文本正文' })
  @IsString()
  @IsNotEmpty()
  bodyHtml: string;

  @ApiPropertyOptional({ type: [AttachmentDto], description: '附件元信息（原型阶段不上传二进制）' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];

  @ApiPropertyOptional({ description: '变更说明' })
  @IsOptional()
  @IsString()
  changeReason?: string;
}

/** PATCH /kb/documents/:id —— 所有字段可选，但至少需要一个 */
export class UpdateDocumentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  category?: string;

  @ApiPropertyOptional({ enum: KB_CLEARANCES })
  @IsOptional()
  @IsIn(KB_CLEARANCES)
  clearance?: (typeof KB_CLEARANCES)[number];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  bodyHtml?: string;

  @ApiPropertyOptional({ type: [AttachmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  changeReason?: string;
}

export class SubmitDocumentDto {
  @ApiProperty({ description: '变更说明（管理员可见）' })
  @IsString()
  @IsNotEmpty()
  changeReason: string;
}
