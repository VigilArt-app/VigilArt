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
  const blocked = !loading && quota?.remaining === 0;

  const launch = async () => {
    // The scan is still running behind the closed dialog: show it, never pay for another.
    if (loading) {
      setOpen(true);
      return;
    }
    if (blocked) return;
    resetState();
    setOpen(true);
    await handleCreate();
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    // A running scan goes on: keep following it, so the page refreshes at the end.
    if (!next && !loading) resetState();
  };

  return {
    blocked,
    scanning: loading,
    launch,
    quotaNote: { quota, loading: quotaLoading, error: quotaError, onRetry: refresh },
    modal: { open, onOpenChange, report, error, loading, progress },
  };
};
