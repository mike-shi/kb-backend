import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBody, ApiOkResponse } from '@nestjs/swagger';
import { LoginDTO } from './dto/login.dto.js';
import { RegisterDTO } from './dto/register.dto.js';
import { UserService } from './user.service.js';
import { UserInfoResponse, type UserInfoVO } from './vo/user-info.vo.js';
import { TokenResponse, type TokenVO } from './vo/token.vo.js';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @ApiBody({ type: RegisterDTO })
  @ApiOkResponse({ description: '注册', type: UserInfoResponse })
  @Post('register')
  register(@Body() registerDto: RegisterDTO): Promise<UserInfoVO> {
    return this.userService.register(registerDto);
  }

  @ApiBody({ type: LoginDTO })
  @ApiOkResponse({ description: '登录', type: TokenResponse })
  @HttpCode(200)
  @Post('login')
  login(@Body() loginDto: LoginDTO): Promise<TokenVO> {
    return this.userService.login(loginDto);
  }
}
