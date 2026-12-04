import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { validateEnvironment } from '../config/environment.js';
import { Article } from '../modules/article/entity/article.entity.js';
import { Tag } from '../modules/tag/entity/tag.entity.js';
import { User } from '../modules/user/entity/user.entity.js';
import { InitialSchema1764547200000 } from './migrations/1764547200000-InitialSchema.js';
import { AddUserRole1764806400000 } from './migrations/1764806400000-AddUserRole.js';

export function createDataSource(): DataSource {
  const config = validateEnvironment(process.env);

  return new DataSource({
    type: 'mysql',
    host: config.DB_HOST as string,
    port: config.DB_PORT as number,
    username: config.DB_USERNAME as string,
    password: config.DB_PASSWORD as string,
    database: config.DB_DATABASE as string,
    charset: 'utf8mb4_unicode_ci',
    timezone: 'Z',
    synchronize: false,
    entities: [User, Article, Tag],
    migrations: [InitialSchema1764547200000, AddUserRole1764806400000],
  });
}
