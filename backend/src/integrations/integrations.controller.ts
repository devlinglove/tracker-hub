import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';

import { IntegrationsService } from './integrations.service';
import { CreateIntegrationDto } from './dto/create-integration.dto';
import { UpdateIntegrationDto } from './dto/update-integration.dto';
import { TestConnectionDto } from './dto/test-connection.dto';

@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Post()
  create(@Body() dto: CreateIntegrationDto) {
    return this.integrationsService.create(dto);
  }

  /** Tries the credentials against the vendor without saving anything. */
  @Post('test-connection')
  @HttpCode(200)
  testConnection(@Body() dto: TestConnectionDto) {
    return this.integrationsService.testConnection(dto);
  }

  @Get('stats')
  stats() {
    return this.integrationsService.stats();
  }

  @Get()
  findAll() {
    return this.integrationsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.integrationsService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateIntegrationDto) {
    return this.integrationsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.integrationsService.remove(id);
  }
}
