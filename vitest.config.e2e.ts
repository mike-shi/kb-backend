import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'a1845d2f1146113c80b5f00b16b507597d90285e2164e6c3ac0bcf64b981236478d9bbc733cb5bfbc43e9a7482d295ee',
      DB_HOST: '127.0.0.1',
      DB_PORT: '3306',
      DB_USERNAME: 'root',
      DB_PASSWORD: '',
      DB_DATABASE: 'blog_serve_test',
      DB_SYNCHRONIZE: 'true',
      CORS_ORIGINS: 'http://127.0.0.1:3000',
      SWAGGER_ENABLED: 'true',
    },
  },
});
