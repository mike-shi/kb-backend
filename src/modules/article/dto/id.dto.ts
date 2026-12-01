import { Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

const regPositive: RegExp = /^[1-9]\d*$/;

export class IdDTO {
  @ApiProperty({
    description: '文章id',
    example: 1,
  })
  @Matches(regPositive, { message: '请输入有效 id' })
  readonly id: number;
}
