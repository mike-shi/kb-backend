import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { KbService } from './kb.service.js';
import { CreateKbDto } from './dto/create-kb.dto.js';
import { UpdateKbDto } from './dto/update-kb.dto.js';

@Controller('kb')
export class KbController {
  constructor(private readonly kbService: KbService) {}

  @Post()
  create(@Body() createKbDto: CreateKbDto) {
    return this.kbService.create(createKbDto);
  }

  @Get()
  findAll() {
    return this.kbService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.kbService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateKbDto: UpdateKbDto) {
    return this.kbService.update(+id, updateKbDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.kbService.remove(+id);
  }
}
