
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';



@Schema({ _id: false })
export class EndpointResponseConfig {
  @Prop()
  dataPath?: string;

  @Prop()
  paginationPath?: string;

  @Prop()
  totalPath?: string;
}

export const EndpointResponseConfigSchema =
  SchemaFactory.createForClass(EndpointResponseConfig);