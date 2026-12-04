import {
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import type { JwtUser } from '../guards/admin.guard.js';
import { NotificationQueryDto } from '../dto/notification.dto.js';
import { KbNotificationService } from '../services/notification.service.js';

type AuthedRequest = Request & { user: JwtUser };

@ApiTags('知识中心 - 通知')
@ApiBearerAuth()
@Controller('kb/notifications')
@UseGuards(AuthGuard('jwt'))
export class KbNotificationController {
  constructor(private readonly service: KbNotificationService) {}

  /** N-11 通知列表 */
  @Get()
  @ApiOperation({ summary: 'N-11 通知列表（按用户归属）' })
  list(@Query() query: NotificationQueryDto, @Req() request: AuthedRequest) {
    return this.service.list(request.user, query);
  }

  /** N-13 全部标为已读，声明在 :id/read 之前 */
  @Patch('read-all')
  @ApiOperation({ summary: 'N-13 全部标为已读' })
  markAllRead(@Req() request: AuthedRequest) {
    return this.service.markAllRead(request.user);
  }

  /** N-12 标记单条已读 */
  @Patch(':id/read')
  @ApiOperation({ summary: 'N-12 标记单条已读' })
  @ApiNotFoundResponse({ description: '通知不存在' })
  markRead(@Param('id') id: string, @Req() request: AuthedRequest) {
    return this.service.markRead(id, request.user);
  }
}
