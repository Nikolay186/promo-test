import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Promocode } from './promocode.entity.js';
import { PromocodesService } from './promocodes.service.js';
import { PromocodesController } from './promocodes.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([Promocode])],
  controllers: [PromocodesController],
  providers: [PromocodesService],
})
export class PromocodesModule {}
