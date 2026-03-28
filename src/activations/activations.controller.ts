import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ActivationsService } from './activations.service.js';
import { ActivateDto } from './activation.dto.js';

@Controller('promocodes')
export class ActivationsController {
  constructor(private readonly service: ActivationsService) {}

  @Post(':id/activate')
  activate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ActivateDto) {
    return this.service.activate(id, dto.email);
  }
}
