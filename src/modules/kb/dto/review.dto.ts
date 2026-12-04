import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export const KB_REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'all'] as const;
export const KB_CHANGE_TYPES = ['新增文档', '修改文档'] as const;

export class ReviewQueryDto {
  @ApiPropertyOptional({ enum: KB_REVIEW_STATUSES, description: '审核状态，all 表示全部' })
  @IsOptional()
  @IsIn(KB_REVIEW_STATUSES)
  status?: (typeof KB_REVIEW_STATUSES)[number];

  @ApiPropertyOptional({ description: '标题/提交人关键字' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: KB_CHANGE_TYPES, description: '变更类型' })
  @IsOptional()
  @IsIn(KB_CHANGE_TYPES)
  type?: (typeof KB_CHANGE_TYPES)[number];
}

export class ApproveDto {
  @ApiPropertyOptional({ description: '审核意见（可空）' })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class RejectDto {
  @ApiProperty({ description: '驳回原因，为空时返回业务错误码 400' })
  @IsOptional()
  @IsString()
  reason?: string;
}
