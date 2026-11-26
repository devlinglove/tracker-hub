
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

import { RequestPlacement } from 'src/common/enums/request-placement.enum';


@Schema({ _id: false })
export class EndpointRequestConfig {
  @Prop({ enum: RequestPlacement })
  placement?: RequestPlacement;

  @Prop({ type: MongooseSchema.Types.Mixed })
  parameters?: Record<string, any>;

  @Prop({ type: MongooseSchema.Types.Mixed })
  headers?: Record<string, any>;

  @Prop({ type: MongooseSchema.Types.Mixed })
  body?: Record<string, any>;
}

export const EndpointRequestConfigSchema =
  SchemaFactory.createForClass(EndpointRequestConfig);