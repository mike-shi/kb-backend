import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BizError } from '../../../interceptor/transform/biz-error.js';
import { KbStore } from '../data/kb-store.js';
import type { KbReviewTask } from '../data/kb-document-mock.data.js';
import type {
  ApproveDto,
  RejectDto,
  ReviewQueryDto,
} from '../dto/review.dto.js';

@Injectable()
export class KbReviewService {
  constructor(private readonly store: KbStore) {}

  /** R-11 待审核按等待时长降序，超时任务优先 */
  tasks(query: ReviewQueryDto): KbReviewTask[] {
    let tasks = this.store.getReviewTasks();
    if (query.status && query.status !== 'all') {
      tasks = tasks.filter((task) => task.status === query.status);
    }
    if (query.q) {
      const keyword = query.q.trim().toLowerCase();
      tasks = tasks.filter(
        (task) =>
          task.title.toLowerCase().includes(keyword) ||
          task.submitter.toLowerCase().includes(keyword),
      );
    }
    if (query.type) {
      tasks = tasks.filter((task) => task.type === query.type);
    }
    return tasks.sort((a, b) => waitingHours(b.waiting) - waitingHours(a.waiting));
  }

  stats() {
    return this.store.getReviewStats();
  }

  detail(id: string): KbReviewTask {
    const task = this.store.getReviewTask(id);
    if (!task) throw new NotFoundException('审核任务不存在');
    return task;
  }

  toggleCheck(id: string, index: number) {
    const checklist = this.store.toggleCheck(id, Number(index));
    if (!checklist) throw new NotFoundException('审核任务或检查项不存在');
    return checklist;
  }

  approve(id: string, dto: ApproveDto): KbReviewTask {
    const task = this.store.getReviewTask(id);
    if (!task) throw new NotFoundException('审核任务不存在');
    if (task.status !== 'pending') {
      throw new BadRequestException('只有待审核任务可以通过');
    }
    const approved = this.store.approveTask(id, dto.comment ?? '');
    if (!approved) throw new NotFoundException('审核任务不存在');
    return approved;
  }

  /** R-16：原因为空时按契约返回 HTTP 200 + 业务码 400 */
  reject(id: string, dto: RejectDto): KbReviewTask | BizError {
    const reason = dto.reason?.trim();
    if (!reason) return new BizError(400, '驳回原因不能为空');

    const task = this.store.getReviewTask(id);
    if (!task) throw new NotFoundException('审核任务不存在');
    if (task.status !== 'pending') {
      throw new BadRequestException('只有待审核任务可以驳回');
    }
    const rejected = this.store.rejectTask(id, reason);
    if (!rejected) throw new NotFoundException('审核任务不存在');
    return rejected;
  }
}

function waitingHours(waiting: string): number {
  return Number(waiting.match(/(\d+)\s*小时/)?.[1] ?? 0);
}
