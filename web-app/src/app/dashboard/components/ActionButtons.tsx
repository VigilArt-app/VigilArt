"use client";

import { useState } from "react";
import { Button } from "../../../components/ui/button";
import { Upload, Search } from "lucide-react";
import { UploadModal } from "./UploadModal";
import { ReportModal } from "./ReportModal";
import { useCreateReport } from "@/src/hooks/useCreateReport";
import { useArtworkCount } from "@/src/hooks/useArtworkCount";
import { useScanQuota } from "@/src/hooks/useScanQuota";
import { useTranslation } from "react-i18next";

interface ActionButtonsProps {
  onUploadComplete?: () => void;
  onScanComplete?: () => void;
}

export default function ActionButtons({ onUploadComplete, onScanComplete }: ActionButtonsProps) {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const { t, i18n } = useTranslation();
  const { quota, loading: quotaLoading, error: quotaError, refresh } = useScanQuota();
  const { loading, error, report, progress, handleCreate, resetState } =
    useCreateReport(refresh, onScanComplete);
  const [uploads, setUploads] = useState(0);
  const { count: artworkCount, limit: artworkLimit, loading: countLoading } = useArtworkCount(uploads);
  const noArtwork = artworkCount === 0;
  const scanDisabled = loading || countLoading || noArtwork || quota?.remaining === 0;

  const handleUploadComplete = () => {
    setUploads((value) => value + 1);
    onUploadComplete?.();
  };

  const handleReportButtonClick = async () => {
    if (scanDisabled) return;
    resetState();
    setReportModalOpen(true);
    await handleCreate();
  };

  const handleReportModalOpenChange = (open: boolean) => {
    setReportModalOpen(open);
    // Closing the modal stops the UI polling (the scan keeps running server-side).
    if (!open) {
      resetState();
    }
  };

  return (
    <>
      <div className="space-y-4 w-full">
        <div className="space-y-2">
          <Button
            variant="outline"
            className="w-full h-20 flex items-center justify-between px-6"
            onClick={() => setUploadModalOpen(true)}
          >
            <span className="font-bold text-lg">{t("dashboard_page.upload.upload_artworks")}</span>
            <Upload className="w-6 h-6" />
          </Button>
          {artworkCount !== null && artworkLimit !== null && (
            <p className="text-sm text-muted-foreground">
              {t("artwork_gallery_page.artworks_count", { count: artworkCount, limit: artworkLimit })}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Button
            variant="outline"
            className="w-full h-20 flex items-center justify-between px-6"
            onClick={handleReportButtonClick}
            disabled={scanDisabled}
            aria-describedby={noArtwork ? "scan-needs-artwork" : undefined}
          >
            <span className="font-bold text-lg">{t("artworks_report_page.create_report")}</span>
            <Search className="w-6 h-6" />
          </Button>
          {noArtwork && (
            <p id="scan-needs-artwork" className="text-sm font-medium">
              {t("artworks_report_page.scan_needs_artwork")}
            </p>
          )}
          {/* Under the button: it reads as a note on what the button allows. */}
          <div className="text-sm text-muted-foreground" role="status" aria-live="polite">
            {quota ? (
              <>
                <p>{t("artworks_report_page.scan_quota", { count: quota.remaining, limit: quota.limit })}</p>
                {quota.remaining === 0 && quota.nextAvailableAt ? (
                  <p>{t("artworks_report_page.next_scan_available", {
                    date: new Date(quota.nextAvailableAt).toLocaleString(i18n.language),
                  })}</p>
                ) : (
                  <p>{t("artworks_report_page.scan_quota_window")}</p>
                )}
              </>
            ) : quotaLoading ? (
              <p>{t("artworks_report_page.scan_quota_loading")}</p>
            ) : quotaError ? (
              <div className="flex flex-wrap items-center gap-2">
                <p>{t("artworks_report_page.scan_quota_unavailable")}</p>
                <Button type="button" variant="link" className="h-auto p-0" onClick={() => void refresh()}>
                  {t("artworks_report_page.scan_quota_retry")}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <UploadModal
        open={uploadModalOpen}
        onOpenChange={setUploadModalOpen}
        onUploadComplete={handleUploadComplete}
      />
      <ReportModal
        open={reportModalOpen}
        onOpenChange={handleReportModalOpenChange}
        report={report}
        error={error}
        loading={loading}
        progress={progress}
      />
    </>
  );
}
