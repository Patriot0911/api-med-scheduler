import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type TExportSlotResult =
  | { acquired: true; release: () => void }
  | { acquired: false; reason: 'user_busy' | 'all_busy' };

/**
 * Limits how many files are generated at once: one per user and EXPORTS_MAX_CONCURRENT in this process
 */
@Injectable()
export class ExportSlotsService {
  private readonly maxConcurrent: number;
  private readonly busyUserIds = new Set<string>();
  private busy = 0;

  constructor(configService: ConfigService) {
    this.maxConcurrent = configService.getOrThrow<number>('exports.maxConcurrent');
  }

  /** Takes both the user's and a process slot, or neither; releasing twice is a no-op */
  tryAcquire(userId: string): TExportSlotResult {
    if (this.busyUserIds.has(userId)) {
      return { acquired: false, reason: 'user_busy', };
    }
    if (this.busy >= this.maxConcurrent) {
      return { acquired: false, reason: 'all_busy', };
    }
    this.busyUserIds.add(userId);
    this.busy++;
    let released = false;
    return {
      acquired: true,
      release: () => {
        if (!released) {
          released = true;
          this.busy--;
          this.busyUserIds.delete(userId);
        }
      },
    };
  }
}
