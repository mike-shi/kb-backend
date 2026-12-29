import type { KbDocument } from '../data/kb-document-mock.data.js';

export interface DocChunk {
  chunkId: string;
  docId: string;
  title: string;
  version: string;
  clearance: string;
  owner: string;
  text: string;
}

const MAX_CHARS = 500;
const MIN_CHARS = 40;

/** 把已发布文档切成可检索的文本块，每块带权限元数据 */
export function chunkDocument(doc: KbDocument): DocChunk[] {
  const paragraphs = htmlToParagraphs(doc.bodyHtml)
    .flatMap((text) => splitLongParagraph(text))
    .filter((text) => text.length >= MIN_CHARS);
  const version = doc.publishedVersion ?? doc.baseVersion;
  return paragraphs.map((text, index) => ({
    chunkId: `${doc.id}:${index}`,
    docId: doc.id,
    title: doc.title,
    version,
    clearance: doc.clearance,
    owner: doc.owner,
    text: `${doc.title}\n${text}`,
  }));
}

/** 极简 HTML 转段落：去掉标签、还原常见实体、按块级标签分行 */
export function htmlToParagraphs(html: string): string[] {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .filter((line) => line.length > 0);
}

function splitLongParagraph(text: string): string[] {
  if (text.length <= MAX_CHARS) return [text];
  const parts: string[] = [];
  let rest = text;
  while (rest.length > MAX_CHARS) {
    let cut = rest.lastIndexOf('。', MAX_CHARS);
    if (cut < MIN_CHARS) cut = rest.lastIndexOf('；', MAX_CHARS);
    if (cut < MIN_CHARS) cut = MAX_CHARS;
    parts.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest.length >= MIN_CHARS) parts.push(rest);
  return parts;
}

/** 余弦相似度，向量维度不一致时返回 0 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
