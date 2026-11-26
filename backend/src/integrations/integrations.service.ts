
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  ProviderIntegration,
} from '../database/schemas/provider-integration.schema';

import {
  TrackerProvider,
} from '../database/schemas/tracker-provider.schema';

import {
  IntegrationSyncState,
} from '../database/schemas/integration-sync-state.schema';

import { CreateIntegrationDto } from './dto/create-integration.dto';

@Injectable()
export class IntegrationsService {
  constructor(
    @InjectModel(ProviderIntegration.name)
    private readonly integrationModel: Model<ProviderIntegration>,

    @InjectModel(TrackerProvider.name)
    private readonly providerModel: Model<TrackerProvider>,

    @InjectModel(IntegrationSyncState.name)
    private readonly syncStateModel: Model<IntegrationSyncState>,
  ) {}

  // CREATE INTEGRATION
  async create(dto: CreateIntegrationDto) {
    // 1. Check whether provider exists
    const provider = await this.providerModel.findOne({
      _id: dto.providerId,
      isActive: true,
    });

    if (!provider) {
      throw new NotFoundException(
        'Active tracker provider not found',
      );
    }

    // 2. Check for duplicate integration name for this provider
    const existing = await this.integrationModel.findOne({
      providerId: dto.providerId,
      name: dto.name,
    });

    if (existing) {
      throw new ConflictException(
        'Integration with this name already exists',
      );
    }

    // 3. Create integration
    const integration = await this.integrationModel.create({
      providerId: provider._id,
      name: dto.name,
      baseUrl: dto.baseUrl,
      //status: dto.status ?? 'active',

      authentication: dto.authentication,
      //settings: dto.settings ?? {},

      polling: {
        enabled: dto.pollingEnabled,
        intervalSeconds:
          dto.pollingIntervalSeconds ?? 300,
      },
    });

    // 4. Automatically create sync state
    try {
      await this.syncStateModel.updateOne(
        {
          integrationId: integration._id,
        },
        {
          $setOnInsert: {
            integrationId: integration._id,
            nextRunAt: new Date(),
            leaseUntil: null,
            attempts: 0,
            lastStatus: 'pending',
            metadata: {},
          },
        },
        {
          upsert: true,
        },
      );
    } catch (error) {
      // Keep integration and sync state consistent.
      // This requires both collections to use the same
      // MongoDB connection and MongoDB transaction support.
      await this.integrationModel.deleteOne({
        _id: integration._id,
      });

      throw error;
    }

    return {
      message: 'Integration created successfully',
      data: integration,
    };
  }

  // GET ALL INTEGRATIONS
  async findAll() {
    return this.integrationModel
      .find()
      .populate('providerId', 'name code adapterKey')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  // GET ONE INTEGRATION
  async findOne(id: string) {
    const integration = await this.integrationModel
      .findById(id)
      .populate('providerId', 'name code adapterKey')
      .lean()
      .exec();

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    return integration;
  }

  // UPDATE INTEGRATION
  async update(id: string, updateDto: Partial<CreateIntegrationDto>) {
    const integration = await this.integrationModel.findById(id);

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    if (updateDto.providerId) {
      const provider = await this.providerModel.findOne({
        _id: updateDto.providerId,
        isActive: true,
      });

      if (!provider) {
        throw new NotFoundException('Active provider not found');
      }

      integration.providerId = provider._id;
    }

    if (updateDto.name !== undefined) {
      integration.name = updateDto.name;
    }

    if (updateDto.baseUrl !== undefined) {
      integration.baseUrl = updateDto.baseUrl;
    }

    if (updateDto.status !== undefined) {
      integration.status = updateDto.status as any;
    }

    if (updateDto.authentication !== undefined) {
      integration.authentication = updateDto.authentication as any;
    }

    if (updateDto.settings !== undefined) {
      //integration.settings = updateDto.settings;
    }

    if (updateDto.pollingEnabled !== undefined) {
      integration.polling.enabled = updateDto.pollingEnabled;
    }

    if (updateDto.pollingIntervalSeconds !== undefined) {
      integration.polling.intervalSeconds =
        updateDto.pollingIntervalSeconds;
    }

    await integration.save();

    // Ensure a sync state exists if polling is enabled.
    if (
      integration.status === 'active' &&
      integration.polling?.enabled
    ) {
      await this.syncStateModel.updateOne(
        { integrationId: integration._id },
        {
          $setOnInsert: {
            integrationId: integration._id,
            nextRunAt: new Date(),
            leaseUntil: null,
            attempts: 0,
            lastStatus: 'pending',
            metadata: {},
          },
        },
        { upsert: true },
      );
    }

    return {
      message: 'Integration updated successfully',
      data: integration,
    };
  }

  // DELETE INTEGRATION
  async remove(id: string) {
    const integration = await this.integrationModel.findById(id);

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    await this.syncStateModel.deleteOne({
      integrationId: integration._id,
    });

    await this.integrationModel.deleteOne({
      _id: integration._id,
    });

    return {
      message: 'Integration deleted successfully',
    };
  }
}
