import type { MigrationInterface, QueryRunner } from 'typeorm';
import { Table, TableColumn, TableForeignKey, TableIndex } from 'typeorm';

export class InitialSchema1764547200000 implements MigrationInterface {
  name = 'InitialSchema1764547200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('user'))) {
      await queryRunner.createTable(
        new Table({
          name: 'user',
          columns: [
            this.idColumn(),
            this.createTimeColumn(),
            this.updateTimeColumn(),
            this.isDeleteColumn(),
            this.versionColumn(),
            new TableColumn({
              name: 'nickname',
              type: 'text',
              isNullable: false,
            }),
            new TableColumn({
              name: 'mobile',
              type: 'varchar',
              length: '20',
              isNullable: false,
            }),
            new TableColumn({
              name: 'password',
              type: 'text',
              isNullable: false,
            }),
            new TableColumn({
              name: 'salt',
              type: 'text',
              isNullable: false,
            }),
          ],
        }),
        true,
      );
      await queryRunner.createIndex(
        'user',
        new TableIndex({
          name: 'UQ_user_mobile',
          columnNames: ['mobile'],
          isUnique: true,
        }),
      );
    }

    if (!(await queryRunner.hasTable('article'))) {
      await queryRunner.createTable(
        new Table({
          name: 'article',
          columns: [
            this.idColumn(),
            this.createTimeColumn(),
            this.updateTimeColumn(),
            this.isDeleteColumn(),
            this.versionColumn(),
            new TableColumn({
              name: 'title',
              type: 'text',
              isNullable: false,
            }),
            new TableColumn({
              name: 'description',
              type: 'text',
              isNullable: false,
            }),
            new TableColumn({
              name: 'content',
              type: 'text',
              isNullable: false,
            }),
          ],
        }),
        true,
      );
    }

    if (!(await queryRunner.hasTable('tag'))) {
      await queryRunner.createTable(
        new Table({
          name: 'tag',
          columns: [
            this.idColumn(),
            new TableColumn({
              name: 'name',
              type: 'varchar',
              length: '50',
              isNullable: false,
            }),
            this.createTimeColumn(),
            this.updateTimeColumn(),
          ],
        }),
        true,
      );
      await queryRunner.createIndex(
        'tag',
        new TableIndex({
          name: 'IDX_tag_name_unique',
          columnNames: ['name'],
          isUnique: true,
        }),
      );
    }

    if (!(await queryRunner.hasTable('article_tag'))) {
      await queryRunner.createTable(
        new Table({
          name: 'article_tag',
          columns: [
            new TableColumn({
              name: 'articleId',
              type: 'int',
              isPrimary: true,
              isNullable: false,
            }),
            new TableColumn({
              name: 'tagId',
              type: 'int',
              isPrimary: true,
              isNullable: false,
            }),
          ],
          foreignKeys: [
            new TableForeignKey({
              name: 'FK_article_tag_article',
              columnNames: ['articleId'],
              referencedTableName: 'article',
              referencedColumnNames: ['id'],
              onDelete: 'CASCADE',
              onUpdate: 'CASCADE',
            }),
            new TableForeignKey({
              name: 'FK_article_tag_tag',
              columnNames: ['tagId'],
              referencedTableName: 'tag',
              referencedColumnNames: ['id'],
              onDelete: 'CASCADE',
              onUpdate: 'CASCADE',
            }),
          ],
        }),
        true,
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('article_tag', true);
    await queryRunner.dropTable('tag', true);
    await queryRunner.dropTable('article', true);
    await queryRunner.dropTable('user', true);
  }

  private idColumn(): TableColumn {
    return new TableColumn({
      name: 'id',
      type: 'int',
      isPrimary: true,
      isGenerated: true,
      generationStrategy: 'increment',
    });
  }

  private createTimeColumn(): TableColumn {
    return new TableColumn({
      name: 'createTime',
      type: 'datetime',
      precision: 6,
      default: 'CURRENT_TIMESTAMP(6)',
      isNullable: false,
    });
  }

  private updateTimeColumn(): TableColumn {
    return new TableColumn({
      name: 'updateTime',
      type: 'datetime',
      precision: 6,
      default: 'CURRENT_TIMESTAMP(6)',
      onUpdate: 'CURRENT_TIMESTAMP(6)',
      isNullable: false,
    });
  }

  private isDeleteColumn(): TableColumn {
    return new TableColumn({
      name: 'isDelete',
      type: 'boolean',
      default: false,
      isNullable: false,
    });
  }

  private versionColumn(): TableColumn {
    return new TableColumn({
      name: 'version',
      type: 'int',
      default: '1',
      isNullable: false,
    });
  }
}
