import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-only-jwt-secret-with-at-least-32-bytes',
      DB_HOST: '127.0.0.1',
      DB_PORT: '3306',
      DB_USERNAME: 'root',
      DB_PASSWORD: '',
      DB_DATABASE: 'blog_serve_test',
      DB_SYNCHRONIZE: 'true',
      CORS_ORIGINS: 'http://127.0.0.1:3000',
      SWAGGER_ENABLED: 'false',
    },
  },
});
