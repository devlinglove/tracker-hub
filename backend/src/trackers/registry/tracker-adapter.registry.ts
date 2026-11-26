import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TrackerAdapter } from 'src/common/interfaces/tracker-adapter.interface';


@Injectable()
export class TrackerAdapterRegistry {

  private readonly adapters = new Map<
    string,
    TrackerAdapter
  >();

  constructor(
    adapters: TrackerAdapter[],
  ) {

    for (const adapter of adapters) {

      const key = adapter.adapterKey.toLowerCase();

      if (this.adapters.has(key)) {
        throw new Error(
          `Duplicate tracker adapter: ${key}`,
        );
      }

      this.adapters.set(key, adapter);
    }
  }

  getAdapter(adapterKey: string): TrackerAdapter {

    const adapter = this.adapters.get(
      adapterKey.toLowerCase(),
    );

    if (!adapter) {
      throw new NotFoundException(
        `Tracker adapter not registered: ${adapterKey}`,
      );
    }

    return adapter;
  }

  getRegisteredAdapters(): string[] {
    return [...this.adapters.keys()];
  }
}