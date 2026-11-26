import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HttpMethod } from 'src/common/enums/http-method.enum';
import { EndpointRequestConfig, EndpointRequestConfigSchema } from './endpoint-request-config.schema';
import { EndpointResponseConfig, EndpointResponseConfigSchema } from './endpoint-response.schema';


@Schema({ _id: false })
export class ProviderEndpointConfig {
  @Prop({
    required: true,
    enum: HttpMethod,
  })
  method: HttpMethod;

  @Prop({ required: true })
  path: string;

  @Prop({ default: true })
  authRequired: boolean;
e
  @Prop({ type: EndpointRequestConfigSchema })
  request?: EndpointRequestConfig;

  @Prop({ type: EndpointResponseConfigSchema })
  response?: EndpointResponseConfig;
}

export const ProviderEndpointConfigSchema = SchemaFactory.createForClass(ProviderEndpointConfig);


