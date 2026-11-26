import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';

export type IntegrationSyncStateDocument =
    HydratedDocument<IntegrationSyncState>;

@Schema({
    timestamps: true,
    collection: 'integration_sync_states',
})
export class IntegrationSyncState {

    @Prop({
        type: MongooseSchema.Types.ObjectId,
        ref: 'ProviderIntegration',
        required: true,
        unique: true,
    })
    integrationId: Types.ObjectId;

    @Prop()
    lastStartedAt?: Date;

    @Prop()
    lastCompletedAt?: Date;

    @Prop()
    lastSuccessfulAt?: Date;

    @Prop()
    lastStatus?: string;

    @Prop()
    lastError?: string;

    @Prop({ type: Object, default: null })
    cursor?: Record<string, unknown> | null;

    @Prop({ type: Object, default: {} })
    metadata: Record<string, unknown>;



    @Prop({ default: Date.now, index: true })
    nextRunAt: Date;

    @Prop({ type: Date, default: null })
    leaseUntil: Date | null;

    @Prop()
    lastEnqueuedAt?: Date;

    @Prop({ type: Number, default: 0 })
    attempts: number;

    @Prop()
    lastJobId?: string;



}

export const IntegrationSyncStateSchema =
    SchemaFactory.createForClass(IntegrationSyncState);


IntegrationSyncStateSchema.index({
    nextRunAt: 1,
    leaseUntil: 1,
});