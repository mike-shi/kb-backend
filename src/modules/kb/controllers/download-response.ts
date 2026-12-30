import type { Response } from 'express';
import type { DifyDownloadedFile } from '../services/dify-file.client.js';

/** 将 Dify 返回的文件内容以附件形式写给客户端，同时不暴露上游鉴权信息 */
export function sendDifyFile(
  res: Response,
  file: DifyDownloadedFile,
  filename: string,
): void {
  const safeName = filename.replace(/[\r\n"\\/]/g, '_').slice(0, 200) || 'download';
  const asciiName = safeName.replace(/[^\x20-\x7E]/g, '_');
  res.setHeader('Content-Type', file.contentType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
  );
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(file.buffer);
}
