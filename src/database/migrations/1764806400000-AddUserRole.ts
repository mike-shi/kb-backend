import type { MigrationInterface, QueryRunner } from 'typeorm';
import { TableColumn } from 'typeorm';

/** 为 user 表增加角色字段，注册用户默认普通用户。 */
export class AddUserRole1764806400000 implements MigrationInterface {
  name = 'AddUserRole1764806400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const hasTable = await queryRunner.hasTable('user');
    if (!hasTable || (await queryRunner.hasColumn('user', 'role'))) return;

    await queryRunner.addColumn(
      'user',
      new TableColumn({
        name: 'role',
        type: 'varchar',
        length: '10',
        default: "'user'",
        isNullable: false,
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('user')) || !(await queryRunner.hasColumn('user', 'role'))) {
      return;
    }
    await queryRunner.dropColumn('user', 'role');
  }
}
