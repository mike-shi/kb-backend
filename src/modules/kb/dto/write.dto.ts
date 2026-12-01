import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import type { MatrixState } from '../data/kb-mock.data.js';

const GRANT_TYPES = ['org', 'role', 'user', 'team', 'tag', 'app'];
const ACTIONS = ['查看', '检索', '预览', '下载', '管理', '获取片段'];
const CLEARANCES = ['公开', '内部', '受控', '秘密'];

export class CreateGrantDto {
  @ApiProperty({ description: '授权对象名称', example: '安全监督部' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ description: '补充描述', example: '集团总部 · 42 人' })
  @IsOptional()
  @IsString()
  sub?: string;

  @ApiProperty({ description: '授权对象类型', enum: GRANT_TYPES, example: 'org' })
  @IsIn(GRANT_TYPES)
  type: string;

  @ApiPropertyOptional({ description: '类型显示名', example: '组织' })
  @IsOptional()
  @IsString()
  typeLabel?: string;

  @ApiPropertyOptional({ description: '图标名', example: 'building' })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional({ description: '头像样式类', example: 'object-org' })
  @IsOptional()
  @IsString()
  avatarCls?: string;

  @ApiProperty({ description: '已授权操作', type: [String], example: ['查看', '检索'] })
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(ACTIONS, { each: true })
  actions: string[];

  @ApiProperty({ description: '密级', enum: CLEARANCES, example: '内部' })
  @IsIn(CLEARANCES)
  clearance: string;

  @ApiPropertyOptional({ description: '继承方式', example: '含下级' })
  @IsOptional()
  @IsString()
  inherit?: string;

  @ApiPropertyOptional({ description: '有效期', example: '长期有效' })
  @IsOptional()
  @IsString()
  expiry?: string;
}

export class RemoveGrantDto {
  @ApiProperty({ description: '授权对象名称', example: '安全监督部' })
  @IsString()
  @IsNotEmpty()
  name: string;
}

export class SimulateDto {
  @ApiProperty({ description: '模拟的用户名', example: '林书禾' })
  @IsString()
  @IsNotEmpty()
  user: string;

  @ApiProperty({ description: '模拟访问的知识标题', example: '集团差旅费用管理办法（2026 版）' })
  @IsString()
  @IsNotEmpty()
  title: string;
}

export class MemberDto {
  @ApiProperty({ description: '姓名', example: '张伟' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ description: '所属部门', example: '安全监督部' })
  @IsOptional()
  @IsString()
  dept?: string;

  @ApiPropertyOptional({ description: '岗位', example: '安全专员' })
  @IsOptional()
  @IsString()
  position?: string;

  @ApiPropertyOptional({ description: '平台角色', example: '知识专员' })
  @IsOptional()
  @IsString()
  role?: string;
}

export class ImportMembersDto {
  @ApiProperty({ description: '成员列表', type: [MemberDto] })
  @IsArray()
  @ArrayNotEmpty()
  members: MemberDto[];
}

export class UpdateOrgDto {
  @ApiPropertyOptional({ description: '负责人', example: '张伟' })
  @IsOptional()
  @IsString()
  leader?: string;

  @ApiPropertyOptional({ description: '成员数', example: '50' })
  @IsOptional()
  @IsString()
  count?: string;
}

export class FavoriteDto {
  @ApiProperty({ description: '知识 id', example: 'r1' })
  @IsString()
  @IsNotEmpty()
  id: string;
}

export class MatrixStateDto implements MatrixState {
  @ApiProperty({ example: '允许' })
  text: string;

  @ApiProperty({ example: 'allow' })
  cls: string;

  @ApiPropertyOptional({ example: 'check' })
  icon?: string;
}
