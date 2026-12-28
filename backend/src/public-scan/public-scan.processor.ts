import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { Job, UnrecoverableError } from "bullmq";
import {
  MatchingPageGet,
  PublicScanResult,
  PublicScanCategoryCount,
  PUBLIC_SCAN_PREVIEW_MATCHES,
  WebsiteCategory
} from "@vigilart/shared";
import { VisualSearchService } from "../visualsearch/visual-search.service";
import { VisualSearchError } from "../visualsearch/visual-search.error";
import { SerpApiAccountService } from "../serpapilens/serpapi-account.service";
import { StorageService } from "../storage/storage.service";
import { normalizeMatchUrl } from "../common/utils/website-class";
import type { PublicScanJobData } from "./services/public-scan.service";
import {
  PUBLIC_SCAN_QUEUE,
  PUBLIC_SCAN_JOB,
  PUBLIC_SCAN_CONCURRENCY
} from "./public-scan.constants";

@Processor(PUBLIC_SCAN_QUEUE, { concurrency: PUBLIC_SCAN_CONCURRENCY })
export class PublicScanProcessor extends WorkerHost {
  private readonly logger = new Logger(PublicScanProcessor.name);

  constructor(
    private readonly visualSearchService: VisualSearchService,
    private readonly storageService: StorageService,
    private readonly serpApiAccount: SerpApiAccountService
  ) {
    super();
  }

  async process(job: Job<PublicScanJobData>): Promise<PublicScanResult | void> {
    if (job.name !== PUBLIC_SCAN_JOB) return;

    const { storageKey } = job.data;
    let result: PublicScanResult;
    try {
      const downloadUrl = await this.storageService.getDownloadUrl(storageKey);
      // The upload reserved the first search only. The account is shared with the
      // artists' scans: with nothing left on it, this fails and stops the retries.
      if (job.attemptsMade > 0) await this.serpApiAccount.reserveSearches(1);
      const matches = await this.visualSearchService.aggregate(downloadUrl);
      result = this.summarize(matches);
    } catch (error) {
      const temporary = this.isTemporary(error);
      // attemptsMade counts previous attempts only while the job is processing.
      const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      // The next attempt searches the same stored image: keep it until then.
      if (temporary && !lastAttempt) throw error;

      await this.deleteImage(storageKey);
      if (temporary) throw error;
      throw new UnrecoverableError(
        error instanceof Error ? error.message : "The scan could not be completed."
      );
    }
    await this.deleteImage(storageKey);
    return result;
  }

  // A wrong key or a refused request fails identically on every attempt, and so
  // does an unexpected error: only provider outages are worth another search.
  private isTemporary(error: unknown): boolean {
    return (
      error instanceof VisualSearchError && error.failure !== "invalid_config"
    );
  }

  // The visitor was told their artwork is deleted after the scan, so this runs
  // on the failure path too. A bucket lifecycle rule covers the case where the
  // worker dies before reaching it: see documentation/public-scan-retention.md.
  private async deleteImage(storageKey: string): Promise<void> {
    await this.storageService.deleteImage(storageKey).catch((error) => {
      this.logger.error(
        `Failed to delete public scan image ${storageKey}`,
        error
      );
    });
  }

  // Counts run on the whole result; only the preview slice is returned, so the
  // hidden matches are never stored in Redis or shipped to the browser.
  private summarize(matches: MatchingPageGet[]): PublicScanResult {
    const byUrl = new Map<string, MatchingPageGet>();
    for (const match of matches) {
      const url = normalizeMatchUrl(match.url);
      if (!byUrl.has(url)) byUrl.set(url, { ...match, url });
    }
    const unique = [...byUrl.values()];

    const counts = new Map<WebsiteCategory, number>();
    for (const match of unique) {
      counts.set(match.category, (counts.get(match.category) ?? 0) + 1);
    }
    const categories: PublicScanCategoryCount[] = [...counts.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    return {
      totalMatches: unique.length,
      matches: unique.slice(0, PUBLIC_SCAN_PREVIEW_MATCHES),
      categories
    };
  }
}
