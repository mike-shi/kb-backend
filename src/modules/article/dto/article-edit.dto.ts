import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  Min,
  ValidateIf,
} from 'class-validator';

export class ArticleEditDTO {
  @ApiProperty({ description: '文章 id', example: 1 })
  @IsInt({ message: 'id 必须是整数' })
  @Min(1, { message: 'id 必须大于 0' })
  @IsNotEmpty({ message: 'id 不能为空' })
  readonly id: number;

  @ApiPropertyOptional({ description: '文章标题' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsNotEmpty({ message: '文章标题不能为空' })
  readonly title?: string;

  @ApiPropertyOptional({ description: '文章描述' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsNotEmpty({ message: '文章描述不能为空' })
  readonly description?: string;

  @ApiPropertyOptional({ description: '文章内容' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsNotEmpty({ message: '文章内容不能为空' })
  readonly content?: string;

  @ApiPropertyOptional({
    description: '文章标签 id；不传表示保持原标签，传空数组表示清空',
    example: [1, 2],
    type: [Number],
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray({ message: 'tagIds 必须是数组' })
  @ArrayUnique({ message: 'tagIds 不能包含重复值' })
  @IsInt({ each: true, message: 'tagIds 必须全部是整数' })
  @Min(1, { each: true, message: 'tagIds 必须全部大于 0' })
  readonly tagIds?: number[];
}
