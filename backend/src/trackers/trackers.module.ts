import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';

import { TrackerHttpClient } from './clients/tracker-http.client';

import { TrackerAdapterRegistry } from './registry/tracker-adapter.registry';
import { EDriveAdapter } from './adaptors/edrive/e-drive.adapter';
import { EDriveClient } from './adaptors/edrive/e-drive.client';

@Module({
  imports: [
    HttpModule.register({
      timeout: 15000,
      maxRedirects: 0,
    }),
  ],

  providers: [
    TrackerHttpClient,
    EDriveClient,
    EDriveAdapter,
    {
      provide: TrackerAdapterRegistry,
      useFactory: (
        eDriveAdapter: EDriveAdapter,
      ) => {
        return new TrackerAdapterRegistry([
          eDriveAdapter,
        ]);
      },
      inject: [EDriveAdapter],
    },
  ],
  exports: [
    TrackerAdapterRegistry,
  ],
})
export class TrackersModule {}