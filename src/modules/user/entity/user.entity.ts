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

  @Column({ type: 'varchar', length: 20 })
  mobile: string;

  @Column('text', { select: false })
  password: string;

  @Column('text', { select: false })
  salt: string;
}
