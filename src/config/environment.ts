export function validateEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const nodeEnv = readString(environment, 'NODE_ENV', 'development');
  const isProduction = nodeEnv === 'production';
  const port = readPort(environment, 'PORT', 3000);
  const host = readString(environment, 'HOST', '127.0.0.1');
  const databasePort = readPort(environment, 'DB_PORT', 3306);
  const databaseSynchronize = readBoolean(
    environment,
    'DB_SYNCHRONIZE',
    !isProduction,
  );
  const jwtSecret = readRequiredString(environment, 'JWT_SECRET');
  const corsOrigins = readString(
    environment,
    'CORS_ORIGINS',
    'http://127.0.0.1:3000',
  );

  if (Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('JWT_SECRET 必须至少包含 32 字节');
  }

  if (isProduction && databaseSynchronize) {
    throw new Error('生产环境必须设置 DB_SYNCHRONIZE=false');
  }

  if (isProduction && corsOrigins.split(',').includes('*')) {
    throw new Error('生产环境 CORS_ORIGINS 不能使用通配符 *');
  }

  if (isProduction) {
    for (const key of [
      'DB_HOST',
      'DB_USERNAME',
      'DB_PASSWORD',
      'DB_DATABASE',
      'CORS_ORIGINS',
    ]) {
      readRequiredString(environment, key);
    }
  }

  return {
    ...environment,
    NODE_ENV: nodeEnv,
    PORT: port,
    HOST: host,
    DB_HOST: readString(environment, 'DB_HOST', '127.0.0.1'),
    DB_PORT: databasePort,
    DB_USERNAME: readString(environment, 'DB_USERNAME', 'root'),
    DB_PASSWORD: readString(environment, 'DB_PASSWORD', ''),
    DB_DATABASE: readString(environment, 'DB_DATABASE', 'blog_serve'),
    DB_SYNCHRONIZE: databaseSynchronize,
    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: readString(environment, 'JWT_EXPIRES_IN', '8h'),
    CORS_ORIGINS: corsOrigins,
    TRUST_PROXY_HOPS: readNonNegativeInteger(
      environment,
      'TRUST_PROXY_HOPS',
      1,
    ),
    SWAGGER_ENABLED: readBoolean(environment, 'SWAGGER_ENABLED', true),
    DASHSCOPE_API_KEY: readString(environment, 'DASHSCOPE_API_KEY', ''),
    DASHSCOPE_BASE_URL: readString(
      environment,
      'DASHSCOPE_BASE_URL',
      'https://dashscope.aliyuncs.com/compatible-mode/v1',
    ),
    DASHSCOPE_EMBEDDING_MODEL: readString(
      environment,
      'DASHSCOPE_EMBEDDING_MODEL',
      'text-embedding-v3',
    ),
    DASHSCOPE_CHAT_MODEL: readString(
      environment,
      'DASHSCOPE_CHAT_MODEL',
      'qwen-plus',
    ),
    DIFY_API_BASE_URL: readString(
      environment,
      'DIFY_API_BASE_URL',
      'https://api.dify.ai/v1',
    ),
    DIFY_API_KEY: readString(environment, 'DIFY_API_KEY', ''),
  };
}

function readString(
  environment: Record<string, unknown>,
  key: string,
  fallback: string,
): string {
  const value = environment[key];
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function readRequiredString(
  environment: Record<string, unknown>,
  key: string,
): string {
  const value = environment[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`缺少必需的环境变量 ${key}`);
  }
  return value;
}

function readPort(
  environment: Record<string, unknown>,
  key: string,
  fallback: number,
): number {
  const value = Number(environment[key] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${key} 必须是 1 到 65535 之间的整数`);
  }
  return value;
}

function readBoolean(
  environment: Record<string, unknown>,
  key: string,
  fallback: boolean,
): boolean {
  const value = environment[key];
  if (value === undefined || value === '') return fallback;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new Error(`${key} 必须是 true 或 false`);
}

function readNonNegativeInteger(
  environment: Record<string, unknown>,
  key: string,
  fallback: number,
): number {
  const value = Number(environment[key] ?? fallback);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${key} 必须是非负整数`);
  }
  return value;
}
