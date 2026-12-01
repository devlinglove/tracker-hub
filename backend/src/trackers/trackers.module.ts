import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';

import { DatabaseModule } from '../database/database.module';
import { TrackerHttpClient } from './clients/tracker-http.client';
import { TrackerAdapterRegistry } from './registry/tracker-adapter.registry';
import { EDriveAdapter } from './adaptors/edrive/e-drive.adapter';
import { EDriveClient } from './adaptors/edrive/e-drive.client';
import { HetoMagnumAdapter } from './adaptors/heto-magnum/heto-magnum.adapter';
import { HetoMagnumClient } from './adaptors/heto-magnum/heto-magnum.client';
import { TrackerAuthService } from './auth/tracker-auth.service';
import { CredentialCipherService } from './auth/credential-cipher.service';

@Module({
  imports: [
    DatabaseModule,
    HttpModule.register({
      timeout: 60000,
      maxRedirects: 0,
    }),
  ],

  providers: [
    CredentialCipherService,
    TrackerAuthService,
    TrackerHttpClient,
    EDriveClient,
    EDriveAdapter,
    HetoMagnumClient,
    HetoMagnumAdapter,
    {
      // Add each provider's adapter here; its adapterKey must match the
      // provider's adapterKey.
      provide: TrackerAdapterRegistry,
      useFactory: (
        eDriveAdapter: EDriveAdapter,
        hetoMagnumAdapter: HetoMagnumAdapter,
      ) => new TrackerAdapterRegistry([eDriveAdapter, hetoMagnumAdapter]),
      inject: [EDriveAdapter, HetoMagnumAdapter],
    },
  ],

  exports: [
    TrackerAdapterRegistry,
    CredentialCipherService,
    TrackerAuthService,
    TrackerHttpClient,
  ],
})
export class TrackersModule {}
