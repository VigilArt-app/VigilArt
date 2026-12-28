"use client";

import { useState } from "react";
import { useCreateReport } from "@/src/hooks/useCreateReport";
import { useScanQuota } from "@/src/hooks/useScanQuota";

/** Everything a "start a scan" button needs: the quota, the launch and its dialog. */
export const useScanLauncher = (onScanComplete?: () => void) => {
  const [open, setOpen] = useState(false);
  const { quota, loading: quotaLoading, error: quotaError, refresh } = useScanQuota();
  const { loading, error, report, progress, handleCreate, resetState } =
    useCreateReport(refresh, onScanComplete);
  const blocked = loading || quota?.remaining === 0;

  const launch = async () => {
    if (blocked) return;
    resetState();
    setOpen(true);
    await handleCreate();
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    // Closing the modal stops the UI polling (the scan keeps running server-side).
    if (!next) resetState();
  };

  return {
    blocked,
    launch,
    quotaNote: { quota, loading: quotaLoading, error: quotaError, onRetry: refresh },
    modal: { open, onOpenChange, report, error, loading, progress },
  };
};
