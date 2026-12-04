import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

@Entity()
@Index('UQ_user_mobile', ['mobile'], { unique: true })
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @CreateDateColumn()
  createTime: Date;

  @UpdateDateColumn()
  updateTime: Date;

  @Column({ default: false })
  isDelete: boolean;

  @VersionColumn()
  version: number;

  @Column('text')
  nickname: string;

  /** 角色：普通用户 / 管理员。管理员可访问审核中心 /kb/review/** */
  @Column({ type: 'varchar', length: 10, default: 'user' })
  role: 'user' | 'admin';

  @Column({ type: 'varchar', length: 20 })
  mobile: string;

  @Column('text', { select: false })
  password: string;

  @Column('text', { select: false })
  salt: string;
}
