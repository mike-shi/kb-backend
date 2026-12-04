import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AdminGuard } from '../guards/admin.guard.js';
import {
  ApproveDto,
  RejectDto,
  ReviewQueryDto,
} from '../dto/review.dto.js';
import { KbReviewService } from '../services/review.service.js';

@ApiTags('知识中心 - 审核')
@ApiBearerAuth()
@Controller('kb/review')
@UseGuards(AuthGuard('jwt'), AdminGuard)
@ApiForbiddenResponse({ description: '需要管理员权限' })
export class KbReviewController {
  constructor(private readonly service: KbReviewService) {}

  /** R-12 审核统计卡 */
  @Get('stats')
  @ApiOperation({ summary: 'R-12 审核统计卡（管理员）' })
  stats() {
    return this.service.stats();
  }

  /** R-11 审核任务列表 */
  @Get('tasks')
  @ApiOperation({ summary: 'R-11 审核任务列表（管理员）' })
  tasks(@Query() query: ReviewQueryDto) {
    return this.service.tasks(query);
  }

  /** R-13 审核任务详情，含在线正文与 diff */
  @Get('tasks/:id')
  @ApiOperation({ summary: 'R-13 审核任务详情（管理员）' })
  @ApiNotFoundResponse({ description: '审核任务不存在' })
  detail(@Param('id') id: string) {
    return this.service.detail(id);
  }

  /** R-14 切换检查项 */
  @Patch('tasks/:id/checklist/:index')
  @ApiOperation({ summary: 'R-14 切换检查项（管理员）' })
  @ApiNotFoundResponse({ description: '审核任务或检查项不存在' })
  toggleCheck(
    @Param('id') id: string,
    @Param('index', ParseIntPipe) index: number,
  ) {
    return this.service.toggleCheck(id, index);
  }

  /** R-15 通过审核 */
  @Post('tasks/:id/approve')
  @HttpCode(200)
  @ApiOperation({ summary: 'R-15 通过审核（管理员）' })
  approve(@Param('id') id: string, @Body() dto: ApproveDto) {
    return this.service.approve(id, dto);
  }

  /** R-16 驳回申请 */
  @Post('tasks/:id/reject')
  @HttpCode(200)
  @ApiOperation({ summary: 'R-16 驳回申请（管理员）' })
  reject(@Param('id') id: string, @Body() dto: RejectDto) {
    return this.service.reject(id, dto);
  }
}
