import { Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

const regPositive: RegExp = /^[1-9]\d*$/;

export class ListDTO {
  @ApiProperty({
    description: '第几页',
    example: 1,
    required: false,
  })
  @Matches(regPositive, { message: 'page 不可小于 0' })
  readonly page: number;

  @ApiProperty({
    description: '第几页',
    example: 1,
    required: false,
  })
  @Matches(regPositive, { message: 'pageSize 不可小于 0' })
  readonly pageSize: number;
}
