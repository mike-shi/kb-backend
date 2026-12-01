import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { KbStore } from '../data/kb-store.js';
import { FavoriteDto } from '../dto/write.dto.js';

interface JwtUser {
  id: number;
  mobile: string;
  nickname: string;
}

@ApiTags('知识中心 - 收藏')
@Controller('kb/favorites')
@UseGuards(AuthGuard('jwt'))
@ApiBearerAuth()
export class KbFavoriteController {
  constructor(private readonly store: KbStore) {}

  @Get()
  @ApiOperation({ summary: '列出当前用户的收藏' })
  list(@Req() request: Request) {
    return { items: this.store.getFavorites(userId(request)) };
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: '收藏知识' })
  add(@Body() dto: FavoriteDto, @Req() request: Request) {
    const id = userId(request);
    const favorited = this.store.toggleFavorite(id, dto.id);
    return { id: dto.id, favorited, items: this.store.getFavorites(id) };
  }

  @Delete(':id')
  @ApiOperation({ summary: '取消收藏' })
  remove(@Param('id') id: string, @Req() request: Request) {
    const userIdValue = userId(request);
    if (this.store.isFavorite(userIdValue, id)) {
      this.store.toggleFavorite(userIdValue, id);
    }
    return { id, favorited: false, items: this.store.getFavorites(userIdValue) };
  }
}

function userId(request: Request): string {
  return String((request as Request & { user: JwtUser }).user.id);
}
