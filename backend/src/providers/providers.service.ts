import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  TrackerProvider,
  TrackerProviderDocument,
} from '../database/schemas/tracker-provider.schema';

import { CreateProviderDto } from './dto/create-provider.dto';
import { UpdateProviderDto } from './dto/update-provider.dto';

@Injectable()
export class ProvidersService {

  constructor(
    @InjectModel(TrackerProvider.name)
    private readonly providerModel:
      Model<TrackerProviderDocument>,
  ) {}

  async create(dto: CreateProviderDto) {

    try {
      return await this.providerModel.create(dto);
    } catch (error) {
      if (error.code === 11000) {
        throw new ConflictException(
          'Provider code already exists',
        );
      }

      throw error;
    }
  }

  async findAll() {

    return this.providerModel
      .find()
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  async findOne(id: string) {

    const provider = await this.providerModel.findById(id);

    if (!provider) {
      throw new NotFoundException(
        'Provider not found',
      );
    }

    return provider;
  }

  async update(
    id: string,
    dto: UpdateProviderDto,
  ) {

    try {
      const provider = await this.providerModel
        .findByIdAndUpdate(
          id,
          { $set: dto },
          {
            new: true,
            runValidators: true,
          },
        );

      if (!provider) {
        throw new NotFoundException(
          'Provider not found',
        );
      }

      return provider;

    } catch (error) {
      if (error.code === 11000) {
        throw new ConflictException(
          'Provider code already exists',
        );
      }

      throw error;
    }
  }

  async remove(id: string) {

    const provider = await this.providerModel
      .findByIdAndDelete(id);

    if (!provider) {
      throw new NotFoundException(
        'Provider not found',
      );
    }

    return {
      message: 'Provider deleted successfully',
    };
  }
}