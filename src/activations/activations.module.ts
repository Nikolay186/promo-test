import { Module } from '@nestjs/common';
import { ActivationsService } from './activations.service.js';
import { ActivationsController } from './activations.controller.js';

@Module({
  controllers: [ActivationsController],
  providers: [ActivationsService],
})
export class ActivationsModule {}
