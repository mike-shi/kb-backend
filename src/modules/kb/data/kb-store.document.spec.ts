import { KbStore } from './kb-store.js';
import type { KbSubmitDto } from './kb-document-mock.data.js';

const viewer = { id: 1, mobile: '13000000000', nickname: '林晓', role: 'user' } as const;
const admin = { ...viewer, nickname: '知识库管理员', role: 'admin' } as const;

const draftInput: KbSubmitDto = {
  title: '测试文档',
  category: '技术方案',
  clearance: '内部',
  tags: ['测试'],
  summary: '摘要',
  bodyHtml: '<h2>标题</h2><p>正文</p>',
};

describe('KbStore 第二阶段状态机', () => {
  let store: KbStore;

  beforeEach(() => {
    store = new KbStore();
  });

  it('创建草稿：状态 draft、版本 v1、归属当前用户', () => {
    const doc = store.createDraft(draftInput, viewer.nickname);
    expect(doc.status).toBe('draft');
    expect(doc.baseVersion).toBe('v1');
    expect(doc.draftVersion).toBe('v1');
    expect(doc.owner).toBe('林晓');
    expect(store.getDocument(doc.id, viewer.nickname, false)?.title).toBe('测试文档');
  });

  it('按 nickname 隔离文档，管理员可见全部', () => {
    expect(store.getDocuments('林晓', false)).toHaveLength(6);
    expect(store.getDocuments('周敏', false).map((doc) => doc.id)).toEqual(['d5']);
    expect(store.getDocument('d5', '林晓', false)).toBeUndefined();
    expect(store.getDocuments('anyone', true)).toHaveLength(8);
  });

  it('提交审核生成任务与通知；撤回删除任务但不生成通知', () => {
    const doc = store.createDraft(draftInput, viewer.nickname);
    const before = store.getNotifications(viewer.nickname, false).length;

    const submitted = store.submitDocument(doc.id, '首次提交');
    expect(submitted?.status).toBe('pending');
    expect(submitted?.taskId).toMatch(/^task-/);
    expect(store.getReviewTask(submitted!.taskId)?.status).toBe('pending');
    expect(store.getReviewTask(submitted!.taskId)?.changeReason).toBe('首次提交');
    expect(store.getNotifications(viewer.nickname, false)).toHaveLength(before + 1);

    expect(store.withdrawDocument(doc.id)).toBe(true);
    expect(store.getDocument(doc.id, viewer.nickname, false)?.status).toBe('draft');
    expect(store.getReviewTask(submitted!.taskId)).toBeUndefined();
    expect(store.getNotifications(viewer.nickname, false)).toHaveLength(before + 1);
  });

  it('撤回会删除待审核任务，重新提交生成新任务', () => {
    const doc = store.createDraft(draftInput, viewer.nickname);
    const first = store.submitDocument(doc.id, '第一次');
    store.withdrawDocument(doc.id);
    const second = store.submitDocument(doc.id, '第二次');

    expect(store.getReviewTask(first!.taskId)).toBeUndefined();
    expect(second?.taskId).not.toBe(first?.taskId);
    expect(store.getDocument(doc.id, viewer.nickname, false)?.draftVersion).toBe('v1');
    expect(store.getReviewTask(second!.taskId)?.changeReason).toBe('第二次');
  });

  it('通过审核：任务 approved、文档 published 且版本上线、生成通知', () => {
    const before = store.getNotifications(viewer.nickname, false).length;
    const task = store.getReviewTask('r1')!;
    const updated = store.approveTask('r1', '审核通过');

    expect(updated?.status).toBe('approved');
    expect(updated?.comment).toBe('审核通过');
    expect(store.getDocument('d1', viewer.nickname, false)).toMatchObject({
      status: 'published',
      baseVersion: task.versionTo,
      publishedVersion: 'v4',
    });
    expect(store.getNotifications(viewer.nickname, false)).toHaveLength(before + 1);
    expect(store.getNotifications(viewer.nickname, false)[0].title).toBe('文档审核通过');
  });

  it('驳回：任务 rejected、文档写入驳回原因、通知展示给作者', () => {
    const updated = store.rejectTask('r1', '请补充制度依据');
    expect(updated?.status).toBe('rejected');
    expect(store.getDocument('d1', viewer.nickname, false)).toMatchObject({
      status: 'rejected',
      rejectReason: '请补充制度依据',
    });
    expect(store.getNotifications(viewer.nickname, false)[0].desc).toContain('请补充制度依据');
  });

  it('检查项切换只影响指定项', () => {
    const before = store.getReviewTask('r1')!.checklist;
    expect(before.every((item) => !item.checked)).toBe(true);
    const after = store.toggleCheck('r1', 2)!;
    expect(after[2].checked).toBe(true);
    expect(after.filter((item) => item.checked)).toHaveLength(1);
    expect(store.toggleCheck('r1', 99)).toBeUndefined();
  });

  it('统计卡按用户可见文档计算，超时按等待时长 ≥24 小时判定', () => {
    expect(store.getDocumentStats(viewer.nickname, false)).toEqual({
      pending: 1,
      published: 2,
      rejected: 1,
      draft: 2,
      pendingOverdue: 0,
    });
    expect(store.getReviewStats().overdue).toBe(1); // 仅 r4 等待 29 小时 ≥ 24 小时
  });

  it('通知按归属隔离：系统通知所有人可见，标记已读只影响本人', () => {
    expect(store.getNotifications('林晓', false)).toHaveLength(4);
    expect(store.getNotifications('周敏', false).map((n) => n.id)).toEqual(['n4']);
    expect(store.markNoteRead('n1', '周敏', false)).toBeUndefined();
    expect(store.markNoteRead('n1', '管理员', true)?.unread).toBe(false);
    expect(store.getNotifications('林晓', false).find((n) => n.id === 'n1')?.unread).toBe(true);
    expect(store.markAllRead('林晓', false)).toBe(2);
    expect(store.getNotifications('林晓', false).every((n) => !n.unread)).toBe(true);
  });

  it('版本记录与附件增删', () => {
    const versions = store.getVersions('d1');
    expect(versions[0]).toMatchObject({ version: 'v4', label: '提交版本' });
    expect(versions[1]).toMatchObject({ version: 'v3', label: '线上版本' });

    const attachment = {
      id: 'a-test', name: '附录.pdf', ext: 'PDF', sizeMB: 1, version: 'v1', addedAt: '2026-12-04 10:00',
    };
    expect(store.addAttachment('d3', attachment)).toBe(true);
    expect(store.getDocument('d3', viewer.nickname, false)?.attachments).toHaveLength(1);
    expect(store.removeAttachment('d3', 'a-test')).toBe(true);
    expect(store.removeAttachment('d3', 'a-test')).toBe(false);
  });

  it('管理员身份不受签名校验影响之外的写操作限制', () => {
    expect(admin.role).toBe('admin');
    expect(store.getDocument('d5', admin.nickname, true)?.id).toBe('d5');
  });
});
