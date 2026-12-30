import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';

/** Express query 中 ?kind=a 为字符串、?kind=a&kind=b 为数组，统一转成数组 */
const toArray = ({ value }: { value: unknown }): unknown =>
  value === undefined ? undefined : Array.isArray(value) ? value : [value];

export class SearchQueryDto {
  @ApiPropertyOptional({ description: '检索关键词', example: '差旅费报销标准' })
  @IsOptional()
  @IsString()
  q?: string = '差旅费报销标准';

  @ApiPropertyOptional({ description: '知识类型（可多选）', type: [String] })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @IsString({ each: true })
  kind?: string[];

  @ApiPropertyOptional({ description: '来源系统（可多选）', type: [String] })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @IsString({ each: true })
  source?: string[];

  @ApiPropertyOptional({ description: '密级（可多选）', type: [String] })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @IsString({ each: true })
  clearance?: string[];

  @ApiPropertyOptional({ description: '时间范围（单选，仅 UI 状态）' })
  @IsOptional()
  @IsString()
  time?: string;

  @ApiPropertyOptional({
    description: '排序方式',
    enum: ['relevance', 'updated', 'authority'],
    example: 'relevance',
  })
  @IsOptional()
  @IsIn(['relevance', 'updated', 'authority'])
  sort?: 'relevance' | 'updated' | 'authority' = 'relevance';
}

export class DirectoryQueryDto {
  @ApiPropertyOptional({ description: '目录节点 id' })
  @IsOptional()
  @IsString()
  nodeId?: string;

  @ApiPropertyOptional({ description: '知识类型筛选', example: '制度' })
  @IsOptional()
  @IsString()
  kind?: string;
}

export class GrantQueryDto {
  @ApiPropertyOptional({ description: '知识空间编码', example: 'KS-SAFE-012' })
  @IsOptional()
  @IsString()
  scopeId?: string;

  @ApiPropertyOptional({ description: '授权对象类型', example: 'org' })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ description: '授权对象名称关键词' })
  @IsOptional()
  @IsString()
  q?: string;
}

export class PreviewQueryDto {
  @ApiPropertyOptional({ description: '知识标题', example: '集团差旅费用管理办法（2026 版）' })
  @IsOptional()
  @IsString()
  title?: string;
}

/** 下载请求：优先使用前端传入的 datasetId + fileId；仅传 title 时按已上传附件记录查找 */
export class DownloadDto {
  @ApiPropertyOptional({ description: 'Dify 知识库文档 ID', example: 'a8e0e5b5-78c6-4130-a5ce-25feb0e0b4ac' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]+$/)
  fileId?: string;

  @ApiPropertyOptional({ description: 'Dify 知识库 ID（由前端传入，优先于附件记录）', example: '39747a55-a5b2-4272-9f6f-d21b53f8a2d6' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]+$/)
  datasetId?: string;

  @ApiPropertyOptional({ description: '知识标题或附件名，用于匹配已上传的 Dify 文件' })
  @IsOptional()
  @IsString()
  title?: string;
}

/** 下载请求：优先使用 Dify fileId；仅传 title 时按已上传附件查找 */
export class DownloadDto {
  @ApiPropertyOptional({ description: 'Dify 文件 ID（对应 /v1/files/{file_id}/preview）', example: 'dify-file-1' })
  @IsOptional()
  @IsString()
  fileId?: string;

  @ApiPropertyOptional({ description: '知识标题或附件名，用于匹配已上传的 Dify 文件' })
  @IsOptional()
  @IsString()
  title?: string;
}

export class IdParamDto {
  @ApiPropertyOptional({ description: '资源 id' })
  @IsString()
  id: string;
}

export class PaginationDto {
  @ApiPropertyOptional({ description: '页码', example: 1, minimum: 1 })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: '每页条数', example: 20, minimum: 1 })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  pageSize?: number = 20;
}
