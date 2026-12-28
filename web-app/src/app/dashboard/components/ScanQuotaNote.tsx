"use client";

import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import type { useScanLauncher } from "@/src/hooks/useScanLauncher";

type ScanQuotaNoteProps = ReturnType<typeof useScanLauncher>["quotaNote"];

export const ScanQuotaNote = ({ quota, loading, error, onRetry }: ScanQuotaNoteProps) => {
  const { t, i18n } = useTranslation();

  return (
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
      ) : loading ? (
        <p>{t("artworks_report_page.scan_quota_loading")}</p>
      ) : error ? (
        <div className="flex flex-wrap items-center gap-2">
          <p>{t("artworks_report_page.scan_quota_unavailable")}</p>
          <Button type="button" variant="link" className="h-auto p-0" onClick={() => void onRetry()}>
            {t("artworks_report_page.scan_quota_retry")}
          </Button>
        </div>
      ) : null}
    </div>
  );
};
