import { Injectable } from '@nestjs/common';
import { CreateKbDto } from './dto/create-kb.dto.js';
import { UpdateKbDto } from './dto/update-kb.dto.js';

@Injectable()
export class KbService {
  create(createKbDto: CreateKbDto) {
    return 'This action adds a new kb';
  }

  findAll() {
    return `This action returns all kb`;
  }

  findOne(id: number) {
    return `This action returns a #${id} kb`;
  }

  update(id: number, updateKbDto: UpdateKbDto) {
    return `This action updates a #${id} kb`;
  }

  remove(id: number) {
    return `This action removes a #${id} kb`;
  }
}
