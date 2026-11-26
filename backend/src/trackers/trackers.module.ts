import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';

import { TrackerHttpClient } from './clients/tracker-http.client';
import { TrackerAdapterRegistry } from './registry/tracker-adapter.registry';
import { EDriveAdapter } from './adaptors/edrive/e-drive.adapter';
import { EDriveClient } from './adaptors/edrive/e-drive.client';
import { TrackerAuthService } from './auth/tracker-auth.service';
import { CredentialCipherService } from './auth/credential-cipher.service';

@Module({
  imports: [
    HttpModule.register({
      timeout: 15000,
      maxRedirects: 0,
    }),
  ],

  providers: [
    CredentialCipherService,
    TrackerAuthService,
    TrackerHttpClient,
    EDriveClient,
    EDriveAdapter,
    {
      provide: TrackerAdapterRegistry,
      useFactory: (eDriveAdapter: EDriveAdapter) =>
        new TrackerAdapterRegistry([eDriveAdapter]),
      inject: [EDriveAdapter],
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
