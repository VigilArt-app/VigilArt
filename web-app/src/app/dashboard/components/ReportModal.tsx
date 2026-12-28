"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../../components/ui/dialog";
import { Button } from "../../../components/ui/button";
import { AlertCircle, CheckCircle } from "lucide-react";
import type { ReportData, ScanProgress } from "@/src/hooks/useCreateReport";
import { RestrictedMatch, matchIdentity } from "../../../components/matches/RestrictedMatch";

interface ReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report: ReportData | null;
  error: string | null;
  loading: boolean;
  progress: ScanProgress | null;
}

export function ReportModal({
  open,
  onOpenChange,
  report,
  error,
  loading,
  progress,
}: ReportModalProps) {
  const { t, i18n } = useTranslation();
  const [showResults, setShowResults] = useState(false);
  const copies = report?.matchingPages?.length ?? 0;
  // Each scan opens on its count, not on the list left open by the previous one.
  useEffect(() => setShowResults(false), [open, report?.id]);
  // Any progress object means the job is running; the bar only makes sense
  // once there is at least one artwork to scan (avoids a 0/0 division).
  const scanStarted = !!progress;
  const hasBar = !!progress && progress.total > 0;
  const percent = hasBar
    ? Math.round((progress.processed / progress.total) * 100)
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {error
              ? t("artworks_report_page.error")
              : report
                ? t("artworks_report_page.report_details")
                : t("artworks_report_page.create_report")}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-8 space-y-4">
            <div className="flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
            <p className="text-center text-sm text-muted-foreground">
              {scanStarted
                ? t("artworks_report_page.scanning_artwork", {
                    processed: progress.processed,
                    total: progress.total,
                  })
                : t("artworks_report_page.queued")}
            </p>
            {hasBar && (
              <div className="w-full bg-muted rounded-full h-2">
                <div
                  className="bg-primary h-2 rounded-full transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
            )}
            <p className="text-center text-sm text-muted-foreground">
              {t("artworks_report_page.closing_keeps_scan")}
            </p>
          </div>
        ) : error ? (
          <div className="flex gap-3 p-4 bg-destructive-muted rounded-lg border border-destructive/30">
            <AlertCircle className="text-destructive flex-shrink-0" />
            <div>
              <p className="font-semibold">{t("artworks_report_page.error")}</p>
              <p className="text-sm mt-1">{error}</p>
            </div>
          </div>
        ) : report ? (
          <div className="space-y-6">
            <div className="flex gap-3 p-4 bg-success-muted rounded-lg border border-success/30">
              <CheckCircle className="text-success flex-shrink-0" />
              <div>
                <p className="text-2xl font-bold">
                  {t("artworks_report_page.copies_found", { count: copies })}
                </p>
                <p className="text-sm mt-1">
                  {t("artworks_report_page.detection_date")} :{" "}
                  {new Date(report.detectionDate).toLocaleString(i18n.language)}
                </p>
                {/* Kept in the summary box: at the end of the list it sat
                    below the fold and nobody saw it. */}
                {/* Gray, not green: it is a limit, not part of the success. */}
                <p className="text-sm text-muted-foreground mt-2">
                  {t("scan_coverage.result_note")}
                </p>
              </div>
            </div>

            {copies > 0 && (
              <Button
                size="lg"
                className="w-full text-base"
                variant={showResults ? "outline" : "default"}
                aria-expanded={showResults}
                onClick={() => setShowResults((value) => !value)}
              >
                {t(showResults ? "artworks_report_page.hide_results" : "artworks_report_page.view_results")}
              </Button>
            )}

            {showResults && copies > 0 && (
              <div>
                <div className="space-y-4 max-h-96 overflow-y-auto">
                  {report.matchingPages.map((page) => (
                    <div
                      key={`${page.artworkId}-${page.id}-${page.url}-${page.firstDetectedAt}`}
                      className="border rounded-lg p-4"
                    >
                      <RestrictedMatch unsafeDomain={!!page.unsafeDomain} resetKey={`${open}-${report.id}-${matchIdentity(page)}`}>
                      <div className="flex gap-4">
                        {page.imageUrl && (
                          <div className="flex-shrink-0">
                            <img
                              src={page.imageUrl}
                              alt={t("artworks_report_page.detected")}
                              className="w-24 h-24 object-cover rounded"
                            />
                          </div>
                        )}
                        <div className="flex-grow min-w-0">
                          <p className="text-sm">
                            <strong>{t("artworks_report_page.category")}:</strong>{" "}
                            {page.category}
                          </p>
                          <p className="text-sm">
                            <strong>{t("artworks_report_page.website")}:</strong>{" "}
                            {page.websiteName}
                          </p>
                          <p className="text-sm">
                            <strong>{t("artworks_report_page.page_title")}:</strong>{" "}
                            {page.pageTitle}
                          </p>
                          <p className="text-sm">
                            <strong>{t("artworks_report_page.first_detected")}:</strong>{" "}
                            {new Date(page.firstDetectedAt).toLocaleString(
                              i18n.language
                            )}
                          </p>
                          {page.unsafeDomain ? (
                            // Blacklisted sites are never opened from VigilArt, even after reveal.
                            <p className="mt-2 break-all text-muted-foreground">{page.url}</p>
                          ) : (
                            <a
                              href={page.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary underline-offset-4 hover:underline text-sm mt-2 inline-block"
                            >
                              {t("artworks_report_page.view_page")} →
                            </a>
                          )}
                        </div>
                      </div>
                      </RestrictedMatch>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        <div className="flex gap-3 justify-end pt-4 border-t">
          {/* "Close", not "Cancel": closing never stopped the scan (the job keeps
              running server-side), and a disabled Cancel looked like a bug. */}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
