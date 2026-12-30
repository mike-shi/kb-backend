import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BizError } from '../../../interceptor/transform/biz-error.js';
import { KbStore } from '../data/kb-store.js';
import { KbReviewService } from './review.service.js';

describe('KbReviewService', () => {
  let store: KbStore;
  let service: KbReviewService;

  beforeEach(() => {
    store = new KbStore();
    service = new KbReviewService(store);
  });

  it('待审核任务按等待时长降序，超时优先', () => {
    expect(service.tasks({}).map((task) => task.id)).toEqual(['r4', 'r2', 'r1', 'r3']);
    expect(service.tasks({ status: 'all' })).toHaveLength(4);
  });

  it('按状态、关键字、类型筛选', () => {
    expect(service.tasks({ q: '林晓' }).map((task) => task.id)).toEqual(['r1']);
    expect(service.tasks({ type: '新增文档' }).map((task) => task.id)).toEqual(['r4', 'r3']);
    store.approveTask('r1', '');
    expect(service.tasks({ status: 'approved' }).map((task) => task.id)).toEqual(['r1']);
  });

  it('统计卡与详情：统计数字与任务列表真实状态一致', () => {
    expect(service.stats()).toEqual({
      pending: 4, processedToday: 0, approvedToday: 0, rejectedToday: 0,
      avgHours: 13.8, overdue: 1,
    });
    expect(service.detail('r1').title).toContain('低空空域');
    expect(() => service.detail('missing')).toThrow(NotFoundException);
  });

  it('通过/驳回后统计卡同步更新，与列表状态一致', () => {
    service.approve('r1', { comment: 'OK' });
    service.reject('r2', { reason: '补充依据' });
    expect(service.stats()).toEqual({
      pending: 2, processedToday: 2, approvedToday: 1, rejectedToday: 1,
      avgHours: 13.8, overdue: 1,
    });
    expect(service.tasks({}).filter((task) => task.status !== 'pending')).toHaveLength(2);
  });

  it('通过审核只允许 pending 任务', () => {
    expect(service.approve('r1', { comment: 'OK' }).status).toBe('approved');
    expect(() => service.approve('r1', {})).toThrow(BadRequestException);
    expect(() => service.approve('missing', {})).toThrow(NotFoundException);
  });

  it('驳回原因为空返回业务错误码，且任务状态不变', () => {
    const result = service.reject('r1', { reason: '   ' });
    expect(result).toBeInstanceOf(BizError);
    expect((result as BizError).code).toBe(400);
    expect(store.getReviewTask('r1')?.status).toBe('pending');
  });

  it('驳回原因合法时写入任务与文档', () => {
    expect(service.reject('r1', { reason: '缺少引用' })).toMatchObject({
      status: 'rejected', comment: '缺少引用',
    });
    expect(store.getDocument('d1', '林晓', false)?.rejectReason).toBe('缺少引用');
  });

  it('切换检查项', () => {
    expect(service.toggleCheck('r1', 0)[0].checked).toBe(true);
    expect(() => service.toggleCheck('r1', 9)).toThrow(NotFoundException);
  });
});
