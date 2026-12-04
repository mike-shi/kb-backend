import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as crypto from 'node:crypto';
import { User } from './entity/user.entity.js';
import { UserService } from './user.service.js';

describe('UserService', () => {
  const userRepository = {
    findOne: vi.fn(),
    createQueryBuilder: vi.fn(),
    create: vi.fn(),
    save: vi.fn(),
    update: vi.fn(),
  };
  const jwtService = {
    signAsync: vi.fn(),
  };
  let service: UserService;

  beforeEach(async () => {
    vi.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
        {
          provide: JwtService,
          useValue: jwtService,
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
  });

  it('does not expose password data after registration', async () => {
    userRepository.findOne.mockResolvedValue(null);
    userRepository.create.mockImplementation((value) => value);
    userRepository.save.mockImplementation(async (value) => ({
      ...value,
      id: 1,
      createTime: new Date('2026-12-01T00:00:00Z'),
      updateTime: new Date('2026-12-01T00:00:00Z'),
    }));

    const result = await service.register({
      mobile: '13088888888',
      nickname: '用户',
      password: 'password-123',
      passwordRepeat: 'password-123',
    });

    expect(userRepository.save).toHaveBeenCalledOnce();
    expect(result.info.nickname).toBe('用户');
    expect(result).not.toHaveProperty('password');
    expect(result.info).not.toHaveProperty('password');
    expect(result.info).not.toHaveProperty('salt');
  });

  it('rejects mismatched registration passwords before querying', async () => {
    await expect(
      service.register({
        mobile: '13088888888',
        nickname: '用户',
        password: 'password-123',
        passwordRepeat: 'different-password',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(userRepository.findOne).not.toHaveBeenCalled();
  });

  it('rejects an existing mobile number', async () => {
    userRepository.findOne.mockResolvedValue({ id: 1 } as User);

    await expect(
      service.register({
        mobile: '13088888888',
        nickname: '用户',
        password: 'password-123',
        passwordRepeat: 'password-123',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('upgrades an existing legacy password after successful login', async () => {
    const salt = Buffer.from('legacy-salt').toString('base64');
    const legacyHash = crypto
      .pbkdf2Sync(
        'password-123',
        Buffer.from(salt, 'base64'),
        10_000,
        16,
        'sha1',
      )
      .toString('base64');
    const user = {
      id: 1,
      mobile: '13088888888',
      nickname: '用户',
      salt,
      password: legacyHash,
    } as User;
    userRepository.createQueryBuilder.mockReturnValue({
      addSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(user),
    });
    jwtService.signAsync.mockResolvedValue('jwt-token');

    const result = await service.login({
      mobile: user.mobile,
      password: 'password-123',
    });

    expect(result.info.token).toBe('jwt-token');
    expect(userRepository.update).toHaveBeenCalledOnce();
    expect(userRepository.update.mock.calls[0][1].password).toContain(
      'pbkdf2-sha256$210000$',
    );
  });

  it('signs the JWT with the user role', async () => {
    const salt = Buffer.from('jwt-salt').toString('base64');
    const password = `pbkdf2-sha256$210000$${crypto
      .pbkdf2Sync('password-123', Buffer.from(salt, 'base64'), 210_000, 32, 'sha256')
      .toString('base64')}`;
    const user = {
      id: 9,
      mobile: '13088888888',
      nickname: '林晓',
      role: 'admin',
      salt,
      password,
    } as User;
    userRepository.createQueryBuilder.mockReturnValue({
      addSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(user),
    });
    jwtService.signAsync.mockResolvedValue('jwt-token');

    await service.login({ mobile: user.mobile, password: 'password-123' });

    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ id: 9, nickname: '林晓', role: 'admin' }),
    );
  });

  it('uses the same error for an unknown account', async () => {
    userRepository.createQueryBuilder.mockReturnValue({
      addSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(null),
    });

    await expect(
      service.login({
        mobile: '13088888888',
        password: 'password-123',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
