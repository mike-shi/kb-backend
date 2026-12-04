import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/** JWT 守卫解析后的用户结构（与 JwtStrategy.validate 保持一致）。 */
export interface JwtUser {
  id: number;
  mobile: string;
  nickname: string;
  role: 'user' | 'admin';
}

/** 审核中心专用守卫：必须已登录且角色为 admin。 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: JwtUser }>();
    if (request.user?.role !== 'admin') {
      throw new ForbiddenException('需要管理员权限');
    }
    return true;
  }
}
