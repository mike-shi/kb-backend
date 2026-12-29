import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export class AskDto {
  @ApiProperty({ description: '用户问题', example: '差旅报销的标准是什么？' })
  @IsString()
  @IsNotEmpty()
  question: string;

  @ApiPropertyOptional({ description: '召回块数', minimum: 1, maximum: 10, default: 3 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  topK?: number;
}

export interface AiReference {
  index: number;
  chunkId: string;
  docId: string;
  title: string;
  version: string;
  clearance: string;
  excerpt: string;
}

export interface AskResult {
  answer: string;
  references: AiReference[];
}
