import { Test, TestingModule } from '@nestjs/testing';
import { KbController } from './kb.controller.js';
import { KbService } from './kb.service.js';

describe('KbController', () => {
  let controller: KbController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [KbController],
      providers: [KbService],
    }).compile();

    controller = module.get<KbController>(KbController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
