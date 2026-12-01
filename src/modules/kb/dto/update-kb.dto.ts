import { PartialType } from '@nestjs/swagger';
import { CreateKbDto } from './create-kb.dto.js';

export class UpdateKbDto extends PartialType(CreateKbDto) {}
