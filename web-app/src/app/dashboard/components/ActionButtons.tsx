"use client";

import { useState } from "react";
import { Button } from "../../../components/ui/button";
import { Upload, Search } from "lucide-react";
import { UploadModal } from "./UploadModal";
import { ReportModal } from "./ReportModal";
import { ScanQuotaNote } from "./ScanQuotaNote";
import { useArtworkCount } from "@/src/hooks/useArtworkCount";
import { useScanLauncher } from "@/src/hooks/useScanLauncher";
import { useTranslation } from "react-i18next";

interface ActionButtonsProps {
  onUploadComplete?: () => void;
  onScanComplete?: () => void;
}

export default function ActionButtons({ onUploadComplete, onScanComplete }: ActionButtonsProps) {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploads, setUploads] = useState(0);
  const { t } = useTranslation();
  const { blocked, scanning, launch, quotaNote, modal } = useScanLauncher(onScanComplete);
  // null means unknown: the scan stays available and the server decides.
  const { count: artworkCount, limit: artworkLimit, loading: countLoading } = useArtworkCount(uploads);

  const handleUploadComplete = () => {
    setUploads((value) => value + 1);
    onUploadComplete?.();
  };

  return (
    <>
      <section className="flex flex-col gap-4 rounded-lg border bg-card p-4 text-card-foreground shadow-sm sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        {artworkCount === 0 ? (
          <>
            <p className="max-w-[60ch]">{t("dashboard_page.upload.add_first_artwork")}</p>
            <Button size="lg" className="h-12 px-8 text-base" onClick={() => setUploadModalOpen(true)}>
              <Upload className="size-5" />
              <span>{t("dashboard_page.upload.add_artwork")}</span>
            </Button>
          </>
        ) : (
          <>
            <div className="space-y-1">
              {artworkCount !== null && (
                <p className="font-medium">
                  {t("artworks_report_page.scan_covers_count", { count: artworkCount })}
                </p>
              )}
              <ScanQuotaNote {...quotaNote} />
            </div>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-start">
              <div className="space-y-1">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 w-full px-6 text-base"
                  onClick={() => setUploadModalOpen(true)}
                >
                  <Upload className="size-5" />
                  <span>{t("dashboard_page.upload.upload_artworks")}</span>
                </Button>
                {artworkCount !== null && artworkLimit !== null && (
                  <p className="text-center text-sm text-muted-foreground">
                    {t("artwork_gallery_page.artworks_count", { count: artworkCount, limit: artworkLimit })}
                  </p>
                )}
              </div>
              <Button size="lg" className="h-12 px-8 text-base" onClick={() => void launch()} disabled={blocked || countLoading}>
                <Search className="size-5" />
                <span>{t(scanning ? "artworks_report_page.view_running_scan" : "artworks_report_page.create_report")}</span>
              </Button>
            </div>
          </>
        )}
      </section>
      <UploadModal
        open={uploadModalOpen}
        onOpenChange={setUploadModalOpen}
        onUploadComplete={handleUploadComplete}
      />
      <ReportModal {...modal} />
    </>
  );
}
