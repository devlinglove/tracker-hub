import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
} from '@nestjs/common';

import { ProvidersService } from './providers.service';
import { TrackerAdapterRegistry } from '../trackers/registry/tracker-adapter.registry';

import { CreateProviderDto } from './dto/create-provider.dto';
import { UpdateProviderDto } from './dto/update-provider.dto';

@Controller('providers')
export class ProvidersController {

  constructor(
    private readonly providersService: ProvidersService,
    private readonly adapterRegistry: TrackerAdapterRegistry,
  ) {}

  @Post()
  create(@Body() dto: CreateProviderDto) {
    return this.providersService.create(dto);
  }

  @Get()
  findAll() {
    return this.providersService.findAll();
  }

  /** Adapter keys registered in TrackersModule, for provider.adapterKey. */
  @Get('adapters')
  adapters() {
    return this.adapterRegistry.getRegisteredAdapters();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.providersService.findOne(id);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProviderDto,
  ) {
    return this.providersService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.providersService.remove(id);
  }
}