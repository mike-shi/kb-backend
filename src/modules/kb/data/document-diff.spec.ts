import { buildDiffHtml } from './document-diff.js';
import { MOCK_EDITOR_HTML, MOCK_ONLINE_HTML } from './kb-document-mock.data.js';

describe('buildDiffHtml', () => {
  it('相同正文原样返回，不产生差异标记', () => {
    const result = buildDiffHtml(MOCK_ONLINE_HTML, MOCK_ONLINE_HTML);
    expect(result.replace(/\s+/g, '')).toBe(MOCK_ONLINE_HTML.replace(/\s+/g, ''));
    expect(result).not.toContain('diff-add');
    expect(result).not.toContain('diff-del');
  });

  it('差异块输出 diff-add / diff-del 标记', () => {
    const result = buildDiffHtml(MOCK_ONLINE_HTML, MOCK_EDITOR_HTML);
    expect(result).toContain('diff-add');
    expect(result).toContain('diff-del');
    expect(result).toContain('需提前提交飞行计划');
    expect(result).toContain('需提前 24 小时提交飞行计划');
  });

  it('差异文本做 HTML 转义，避免特殊字符直接注入', () => {
    const result = buildDiffHtml('<p>旧</p>', '<p>新 & 特殊 "字符"</p>');
    expect(result).toContain('&amp;');
    expect(result).toContain('&quot;');
    expect(result).toContain('diff-add');
  });

  it('空正文返回空字符串', () => {
    expect(buildDiffHtml('', '')).toBe('');
  });
});
