import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateTagDto {
  @ApiProperty({ description: '标签名称', example: 'NestJS' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '标签名称必须是字符串' })
  @IsNotEmpty({ message: '标签名称不能为空' })
  @MaxLength(50, { message: '标签名称不能超过 50 个字符' })
  readonly name: string;
}
