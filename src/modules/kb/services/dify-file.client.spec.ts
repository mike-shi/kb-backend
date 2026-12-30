import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DifyFileClient, type DifyUploadInput } from './dify-file.client.js';

const input: DifyUploadInput = {
  buffer: Buffer.from('%PDF-1.4 test'),
  filename: '附录说明.pdf',
  mimetype: 'application/pdf',
  user: '13000000001',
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

describe('DifyFileClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('未配置 key 时抛出 503', async () => {
    const client = makeClient('');
    expect(client.configured).toBe(false);
    await expect(client.upload(input)).rejects.toThrow(ServiceUnavailableException);
  });

  it('按 /v1/files/upload 契约发送 multipart，中文文件名与 user 均正确', async () => {
    const fetchSpy = stubFetch(201, {
      id: 'dify-file-1',
      name: '附录说明.pdf',
      size: 13,
      extension: 'pdf',
      source_url: 'https://upload.dify.ai/files/dify-file-1?sign=test',
    });
    const client = makeClient();
    const result = await client.upload(input);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(fetchSpy).mock.calls[0];
    expect(url).toBe('https://api.dify.ai/v1/files/upload');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer dataset-test-key',
    });

    const form = init?.body as FormData;
    const file = form.get('file') as File;
    expect(file.name).toBe('附录说明.pdf');
    expect(file.type).toBe('application/pdf');
    expect(file.size).toBe(input.buffer.length);
    expect(form.get('user')).toBe('13000000001');

    expect(result.id).toBe('dify-file-1');
    expect(result.source_url).toContain('sign=test');
  });

  it('拒绝包含路径分隔符的文件名', async () => {
    const fetchSpy = stubFetch(201, { id: 'x' });
    await expect(
      makeClient().upload({ ...input, filename: '../secret.pdf' }),
    ).rejects.toThrow(BadRequestException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('Dify 400/413/415 映射为 400 并携带上游错误信息', async () => {
    stubFetch(413, { code: 'file_too_large', message: 'File size exceeded. The limit is 15 MiB.' });
    await expect(makeClient().upload(input)).rejects.toThrow(
      /Dify 拒绝上传：file_too_large: File size exceeded/,
    );
  });

  it('Dify 鉴权失败或响应缺少 id 时映射为 502', async () => {
    stubFetch(401, { code: 'unauthorized', message: 'Invalid API key' });
    await expect(makeClient().upload(input)).rejects.toThrow(BadGatewayException);

    stubFetch(201, { name: 'no-id.pdf' });
    await expect(makeClient().upload(input)).rejects.toThrow(
      /缺少文件 id/,
    );
  });

  it('download 调用 /v1/files/{file_id}/preview 并返回二进制内容', async () => {
    const bytes = Buffer.from('%PDF-1.4 preview content');
    const fetchSpy = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/pdf' }),
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      json: async () => ({}),
    })) as unknown as typeof globalThis.fetch;
    vi.stubGlobal('fetch', fetchSpy);

    const result = await makeClient().download('dify-file-1');
    expect(result.buffer).toEqual(bytes);
    expect(result.contentType).toBe('application/pdf');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(fetchSpy).mock.calls[0];
    expect(url).toBe('https://api.dify.ai/v1/files/dify-file-1/preview');
    expect(init?.method).toBe('GET');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer dataset-test-key',
    });
  });

  it('download 拒绝非法 fileId，未配置 key 报 503', async () => {
    const fetchSpy = stubFetch(200, {});
    await expect(makeClient().download('../secret')).rejects.toThrow(BadRequestException);
    expect(fetchSpy).not.toHaveBeenCalled();
    await expect(makeClient('').download('dify-file-1')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('download 将 Dify 404 映射为 404，401 映射为 502', async () => {
    stubFetch(404, { code: 'not_found', message: 'File not found' });
    await expect(makeClient().download('missing')).rejects.toThrow(NotFoundException);

    stubFetch(401, { code: 'unauthorized', message: 'Invalid API key' });
    await expect(makeClient().download('dify-file-1')).rejects.toThrow(BadGatewayException);
  });
});
