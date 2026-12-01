import { ApiProperty } from '@nestjs/swagger';

export class TagItemVo {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'NestJS' })
  name: string;

  @ApiProperty({ example: 0 })
  articleCount: number;
}

export class TagArticleListVo {
  @ApiProperty({ type: TagItemVo })
  tag: TagItemVo;

  @ApiProperty({ example: 10 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  pageSize: number;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  items: Array<Record<string, unknown>>;
}
