import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as crypto from 'node:crypto';
import { QueryFailedError, Repository } from 'typeorm';
import { LoginDTO } from './dto/login.dto.js';
import { RegisterDTO } from './dto/register.dto.js';
import { User } from './entity/user.entity.js';
import type { TokenVO } from './vo/token.vo.js';
import type { UserInfoVO } from './vo/user-info.vo.js';

const DUMMY_SALT = 'ZHVtbXk=';
const PASSWORD_HASH_PREFIX = 'pbkdf2-sha256$210000$';
const DUMMY_PASSWORD_HASH = `${PASSWORD_HASH_PREFIX}${Buffer.alloc(32).toString('base64')}`;

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  async checkRegisterForm(registerDto: RegisterDTO): Promise<void> {
    if (registerDto.password !== registerDto.passwordRepeat) {
      throw new BadRequestException('两次输入的密码不一致');
    }

    const hasUser = await this.userRepository.findOne({
      where: { mobile: registerDto.mobile },
    });
    if (hasUser) {
      throw new ConflictException('用户已存在');
    }
  }

  async checkLoginForm(loginDto: LoginDTO): Promise<User> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.salt')
      .addSelect('user.password')
      .where('user.mobile = :mobile', { mobile: loginDto.mobile })
      .getOne();

    const passwordMatches = await verifyPassword(
      loginDto.password,
      user?.salt ?? DUMMY_SALT,
      user?.password ?? DUMMY_PASSWORD_HASH,
    );

    if (!passwordMatches || !user) {
      throw new UnauthorizedException('手机号或密码错误');
    }

    if (!user.password.startsWith(PASSWORD_HASH_PREFIX)) {
      const salt = makeSalt();
      await this.userRepository.update(
        { id: user.id },
        {
          salt,
          password: await encryptPassword(loginDto.password, salt),
        },
      );
    }

    return user;
  }

  async login(loginDto: LoginDTO): Promise<TokenVO> {
    const user = await this.checkLoginForm(loginDto);
    const token = await this.certificate(user);
    return {
      info: {
        token,
      },
    };
  }

  async register(registerDto: RegisterDTO): Promise<UserInfoVO> {
    await this.checkRegisterForm(registerDto);

    const salt = makeSalt();
    const password = await encryptPassword(registerDto.password, salt);

    const newUser = this.userRepository.create({
      nickname: registerDto.nickname,
      mobile: registerDto.mobile,
      password,
      salt,
    });
    let savedUser: User;
    try {
      savedUser = await this.userRepository.save(newUser);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (
          error as QueryFailedError & {
            driverError?: { code?: string };
          }
        ).driverError?.code === 'ER_DUP_ENTRY'
      ) {
        throw new ConflictException('用户已存在');
      }
      throw error;
    }

    return {
      info: {
        id: savedUser.id,
        nickname: savedUser.nickname,
        mobile: savedUser.mobile,
        role: savedUser.role ?? 'user',
        createTime: savedUser.createTime,
        updateTime: savedUser.updateTime,
      },
    };
  }

  private async certificate(user: User): Promise<string> {
    return this.jwtService.signAsync({
      id: user.id,
      nickname: user.nickname,
      mobile: user.mobile,
      role: user.role ?? 'user',
    });
  }
}

export function makeSalt(): string {
  return crypto.randomBytes(16).toString('base64');
}

export function encryptPassword(
  password: string,
  salt: string,
): Promise<string> {
  return encryptWithParameters(password, salt, 210_000, 32, 'sha256').then(
    (derivedKey) => `${PASSWORD_HASH_PREFIX}${derivedKey}`,
  );
}

async function verifyPassword(
  password: string,
  salt: string,
  storedHash: string,
): Promise<boolean> {
  if (storedHash.startsWith(PASSWORD_HASH_PREFIX)) {
    const currentHash = await encryptPassword(password, salt);
    return safeCompare(currentHash, storedHash);
  }

  // Existing users were hashed with the original project parameters.
  const legacyHash = await encryptWithParameters(
    password,
    salt,
    10_000,
    16,
    'sha1',
  );
  return safeCompare(legacyHash, storedHash);
}

function encryptWithParameters(
  password: string,
  salt: string,
  iterations: number,
  keyLength: number,
  digest: 'sha1' | 'sha256',
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!password || !salt) {
      resolve('');
      return;
    }

    const saltBuffer = Buffer.from(salt, 'base64');
    crypto.pbkdf2(
      password,
      saltBuffer,
      iterations,
      keyLength,
      digest,
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey.toString('base64'));
      },
    );
  });
}

function safeCompare(current: string, expected: string): boolean {
  const currentBuffer = Buffer.from(current);
  const expectedBuffer = Buffer.from(expected);
  return (
    currentBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(currentBuffer, expectedBuffer)
  );
}
