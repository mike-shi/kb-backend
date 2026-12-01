import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  Min,
  ValidateIf,
} from 'class-validator';

export class ArticleCreateDTO {
  @ApiProperty({ description: '文章标题', example: 'NestJS 多对多关系' })
  @IsNotEmpty({ message: '请输入文章标题' })
  readonly title: string;

  @ApiProperty({ description: '文章描述', example: '文章简介' })
  @IsNotEmpty({ message: '请输入文章描述' })
  readonly description: string;

  @ApiProperty({ description: '文章内容', example: '文章正文' })
  @IsNotEmpty({ message: '请输入文章内容' })
  readonly content: string;

  @ApiPropertyOptional({
    description: '文章标签 id',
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
