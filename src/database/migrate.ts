import { createDataSource } from './data-source.js';

async function migrate() {
  const dataSource = createDataSource();
  await dataSource.initialize();

  try {
    const migrations = await dataSource.runMigrations({
      transaction: 'each',
    });
    if (migrations.length === 0) {
      console.log('Database schema is already up to date.');
      return;
    }

    for (const migration of migrations) {
      console.log(`Applied migration: ${migration.name}`);
    }
  } finally {
    await dataSource.destroy();
  }
}

migrate().catch((error: unknown) => {
  console.error('Database migration failed.', error);
  process.exitCode = 1;
});
