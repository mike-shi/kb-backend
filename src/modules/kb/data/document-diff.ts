/**
 * 审核对比 HTML 生成。
 * 以块级元素为单位做 LCS 比较，相同块原样保留；差异块只输出转义后的纯文本，
 * 避免把不可信正文直接拼进 diff（用户要求原型阶段暂不净化正文本身，但 diff 展示必须转义）。
 */

const BLOCK_PATTERN = /<(h[1-6]|p|ul|ol|li|blockquote|pre)\b[^>]*>[\s\S]*?<\/\1>/gi;

export function buildDiffHtml(onlineHtml: string, draftHtml: string): string {
  const before = splitBlocks(onlineHtml);
  const after = splitBlocks(draftHtml);
  const rows = lcsTable(before, after);
  const output: string[] = [];

  let i = 0;
  let j = 0;
  while (i < before.length && j < after.length) {
    if (before[i].trim() === after[j].trim()) {
      output.push(before[i]);
      i += 1;
      j += 1;
    } else if (rows[i + 1][j] >= rows[i][j + 1]) {
      output.push(`<span class="diff-del">${escapeHtml(textOf(before[i]))}</span>`);
      i += 1;
    } else {
      output.push(`<span class="diff-add">${escapeHtml(textOf(after[j]))}</span>`);
      j += 1;
    }
  }
  while (i < before.length) {
    output.push(`<span class="diff-del">${escapeHtml(textOf(before[i]))}</span>`);
    i += 1;
  }
  while (j < after.length) {
    output.push(`<span class="diff-add">${escapeHtml(textOf(after[j]))}</span>`);
    j += 1;
  }

  return output.join('');
}

function splitBlocks(html: string): string[] {
  return html.match(BLOCK_PATTERN) ?? [];
}

function lcsTable(before: string[], after: string[]): number[][] {
  const rows: number[][] = Array.from({ length: before.length + 1 }, () =>
    Array.from<number>({ length: after.length + 1 }).fill(0),
  );
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      rows[i][j] =
        before[i].trim() === after[j].trim()
          ? rows[i + 1][j + 1] + 1
          : Math.max(rows[i + 1][j], rows[i][j + 1]);
    }
  }
  return rows;
}

function textOf(block: string): string {
  return block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
