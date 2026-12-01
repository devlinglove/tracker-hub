import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ProviderEndpointConfig, ProviderEndpointConfigSchema } from './provider-endpoint-config.schema';


@Schema({ _id: false })
export class ProviderEndpoints {
  @Prop({ type: ProviderEndpointConfigSchema })
  vehicles?: ProviderEndpointConfig;

  @Prop({ type: ProviderEndpointConfigSchema })
  locations?: ProviderEndpointConfig;

  @Prop({ type: ProviderEndpointConfigSchema })
  history?: ProviderEndpointConfig;
}

export const ProviderEndpointsSchema = SchemaFactory.createForClass(ProviderEndpoints);