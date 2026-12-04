import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class NotificationQueryDto {
  @ApiPropertyOptional({ enum: ['review', 'system'], description: '通知类型' })
  @IsOptional()
  @IsIn(['review', 'system'])
  type?: 'review' | 'system';

  @ApiPropertyOptional({ description: '只看未读', example: true })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unreadOnly?: boolean;
}
