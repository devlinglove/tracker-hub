import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HttpMethod } from 'src/common/enums/http-method.enum';


@Schema({ _id: false })
export class TokenConfig {
  @Prop({ required: true })
  responsePath: string;

  @Prop({ default: 'Bearer' })
  type: string;

  @Prop()
  expiresInPath?: string;

  @Prop()
  refreshTokenPath?: string;

  @Prop()
  refreshEndpoint?: string;

  @Prop({ enum: HttpMethod })
  refreshMethod?: HttpMethod;
}

export const TokenConfigSchema =
  SchemaFactory.createForClass(TokenConfig);