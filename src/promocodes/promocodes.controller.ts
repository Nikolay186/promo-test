import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { PromocodesService } from './promocodes.service.js';
import { CreatePromocodeDto } from './promocode.dto.js';

@Controller('promocodes')
export class PromocodesController {
  constructor(private readonly service: PromocodesService) {}

  @Post()
  create(@Body() dto: CreatePromocodeDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }
}
