import { ApiProperty } from '@nestjs/swagger';

export class UserInfoItem {
  @ApiProperty({ description: '用户 id', example: 1 })
  id: number;

  @ApiProperty({ description: '昵称', example: 'NestJS 用户' })
  nickname: string;

  @ApiProperty({ description: '手机号', example: '13088888888' })
  mobile: string;

  @ApiProperty({ description: '角色', enum: ['user', 'admin'], example: 'user' })
  role: 'user' | 'admin';

  @ApiProperty({ description: '创建时间', example: '2026-12-01T00:00:00.000Z' })
  createTime: Date;

  @ApiProperty({ description: '更新时间', example: '2026-12-01T00:00:00.000Z' })
  updateTime: Date;
}

export class UserInfoVO {
  @ApiProperty({ type: UserInfoItem })
  info: UserInfoItem;
}

export class UserInfoResponse {
  @ApiProperty({ description: '状态码', example: 200 })
  code: number;

  @ApiProperty({ description: '数据', type: () => UserInfoVO })
  data: UserInfoVO;

  @ApiProperty({ description: '请求结果信息', example: 'success' })
  message: string;
}
