import { validateEnvironment } from './environment.js';

const validProductionEnvironment = {
  NODE_ENV: 'production',
  DB_HOST: 'mysql.internal',
  DB_PORT: '3306',
  DB_USERNAME: 'blog_app',
  DB_PASSWORD: 'database-password',
  DB_DATABASE: 'blog_serve',
  DB_SYNCHRONIZE: 'false',
  JWT_SECRET: 'a'.repeat(48),
  CORS_ORIGINS: 'https://www.example.com',
};

describe('validateEnvironment', () => {
  it('parses production environment values', () => {
    const result = validateEnvironment(validProductionEnvironment);

    expect(result.DB_PORT).toBe(3306);
    expect(result.DB_SYNCHRONIZE).toBe(false);
    expect(result.SWAGGER_ENABLED).toBe(true);
    expect(result.HOST).toBe('127.0.0.1');
  });

  it('rejects a JWT secret shorter than 32 bytes', () => {
    expect(() =>
      validateEnvironment({
        ...validProductionEnvironment,
        JWT_SECRET: 'too-short',
      }),
    ).toThrow('JWT_SECRET 必须至少包含 32 字节');
  });

  it('rejects schema synchronization in production', () => {
    expect(() =>
      validateEnvironment({
        ...validProductionEnvironment,
        DB_SYNCHRONIZE: 'true',
      }),
    ).toThrow('生产环境必须设置 DB_SYNCHRONIZE=false');
  });

  it('rejects wildcard CORS in production', () => {
    expect(() =>
      validateEnvironment({
        ...validProductionEnvironment,
        CORS_ORIGINS: '*',
      }),
    ).toThrow('生产环境 CORS_ORIGINS 不能使用通配符 *');
  });
});
