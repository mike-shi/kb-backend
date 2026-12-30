import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DifyFileClient, type DifyDatasetUploadInput } from './dify-file.client.js';

const DATASET_ID = '39747a55-a5b2-4272-9f6f-d21b53f8a2d6';
const DOC_ID = 'a8e0e5b5-78c6-4130-a5ce-25feb0e0b4ac';
const SIGNED_URL = 'https://upload.dify.ai/files/file-1/file-preview?sign=abc';

const input: DifyDatasetUploadInput = {
  buffer: Buffer.from('%PDF-1.4 test'),
  filename: '附录说明.pdf',
  mimetype: 'application/pdf',
  datasetId: DATASET_ID,
};

function makeClient(apiKey = 'dataset-test-key', baseUrl = 'https://api.dify.ai/v1/') {
  return new DifyFileClient({
    getOrThrow: (key: string) =>
      key === 'DIFY_API_KEY' ? apiKey : baseUrl,
  } as ConfigService);
}

function stubFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })) as unknown as typeof globalThis.fetch;
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('DifyFileClient（知识库 API）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('未配置 key 报 503，缺少前端传入的 datasetId 报 400', async () => {
    const noKey = makeClient('');
    expect(noKey.configured).toBe(false);
    await expect(noKey.createDocument(input)).rejects.toThrow(ServiceUnavailableException);

    await expect(makeClient().createDocument({ ...input, datasetId: '' }))
      .rejects.toThrow(/缺少知识库 ID/);
    await expect(makeClient().downloadDocument('', DOC_ID))
      .rejects.toThrow(/缺少知识库 ID/);
  });

  it('按 create-by-file 契约上传到前端指定的知识库并携带 data 配置', async () => {
    const fetchSpy = stubFetch(200, {
      document: { id: DOC_ID, name: '附录说明.pdf', indexing_status: 'indexing' },
      batch: '20250306150245647595',
    });
    const client = makeClient();
    const result = await client.createDocument(input);

    expect(result.document.id).toBe(DOC_ID);
    expect(result.batch).toBe('20250306150245647595');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(fetchSpy).mock.calls[0];
    expect(url).toBe(
      `https://api.dify.ai/v1/datasets/${DATASET_ID}/document/create-by-file`,
    );
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer dataset-test-key',
    });

    const form = init?.body as FormData;
    const file = form.get('file') as File;
    expect(file.name).toBe('附录说明.pdf');
    expect(file.type).toBe('application/pdf');
    expect(file.size).toBe(input.buffer.length);
    expect(JSON.parse(form.get('data') as string)).toEqual({
      process_rule: { mode: 'automatic' },
    });
  });

  it('拒绝路径穿越的文件名或非法知识库 ID', async () => {
    const fetchSpy = stubFetch(200, { document: { id: DOC_ID } });
    await expect(
      makeClient().createDocument({ ...input, filename: '../secret.pdf' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      makeClient().createDocument({ ...input, datasetId: '../bad' }),
    ).rejects.toThrow(BadRequestException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('Dify 400/413/415 映射为 400，401/403 映射为 502，缺 document.id 映射为 502', async () => {
    stubFetch(413, { code: 'file_too_large', message: 'File size exceeded. The limit is 15 MiB.' });
    await expect(makeClient().createDocument(input)).rejects.toThrow(
      /file_too_large: File size exceeded/,
    );
    stubFetch(401, { code: 'unauthorized', message: 'Access token is invalid' });
    await expect(makeClient().createDocument(input)).rejects.toThrow(BadGatewayException);
    stubFetch(200, { batch: 'x' });
    await expect(makeClient().createDocument(input)).rejects.toThrow(/缺少 document.id/);
  });

  it('downloadDocument 先取签名 URL 再下载原始文件，不带 API Key', async () => {
    const bytes = Buffer.from('%PDF-1.4 from dify dataset');
    const fetchSpy = vi.fn(async (url: string) => {
      if (String(url).includes('/download')) {
        return { ok: true, status: 200, json: async () => ({ url: SIGNED_URL }) };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/pdf' }),
        arrayBuffer: async () =>
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      };
    }) as unknown as typeof globalThis.fetch;
    vi.stubGlobal('fetch', fetchSpy);

    const result = await makeClient().downloadDocument(DATASET_ID, DOC_ID);
    expect(result.buffer).toEqual(bytes);
    expect(result.contentType).toBe('application/pdf');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const [apiUrl, apiInit] = vi.mocked(fetchSpy).mock.calls[0];
    expect(apiUrl).toBe(
      `https://api.dify.ai/v1/datasets/${DATASET_ID}/documents/${DOC_ID}/download`,
    );
    expect(apiInit?.headers).toMatchObject({
      Authorization: 'Bearer dataset-test-key',
    });
    const [signedUrl, signedInit] = vi.mocked(fetchSpy).mock.calls[1];
    expect(signedUrl).toBe(SIGNED_URL);
    expect(signedInit?.headers).toBeUndefined();
  });

  it('Dify 404 映射为 404 并提示检查 datasetId，签名 URL 缺失映射为 502', async () => {
    stubFetch(404, {});
    await expect(makeClient().createDocument(input)).rejects.toThrow(
      /datasetId/,
    );
    stubFetch(404, { code: 'not_found', message: 'Document not found' });
    await expect(makeClient().downloadDocument(DATASET_ID, DOC_ID)).rejects.toThrow(
      NotFoundException,
    );
    stubFetch(200, {});
    await expect(makeClient().downloadDocument(DATASET_ID, DOC_ID)).rejects.toThrow(
      /缺少有效的签名 URL/,
    );
  });
});
