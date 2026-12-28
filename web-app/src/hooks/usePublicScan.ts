"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PublicScanAllowance,
  PublicScanResult,
  PublicScanStatus
} from "@vigilart/shared";
import { API_BASE_URL } from "../config";

const POLL_INTERVAL_MS = 2000;
// The worker makes up to 3 attempts of 120 seconds, 15 seconds of pauses
// included; this leaves room for a queue wait on top. Giving up earlier would
// invite the visitor to pay for a second scan while the first one still runs.
const POLL_TIMEOUT_MS = 8 * 60 * 1000;
// About 30 seconds without any answer: past a blip, the visitor must be told.
const MAX_LOST_POLLS = 15;

export type ScanPhase = "idle" | "uploading" | "scanning" | "done" | "error";

export type ScanErrorKind =
  | "wrong_type"
  | "too_large"
  | "bot_check"
  | "rate_limited"
  | "scan_failed"
  | "generic";

interface Envelope<T> {
  data: T;
}

function errorKindFor(status: number): ScanErrorKind {
  // The only 400 this route returns is a rejected image: the browser reports a
  // file's type from its name, so a renamed file passes the check in the panel
  // and is caught server-side by its actual bytes.
  if (status === 400) return "wrong_type";
  if (status === 413) return "too_large";
  if (status === 403) return "bot_check";
  if (status === 429) return "rate_limited";
  return "generic";
}

export function usePublicScan() {
  const [phase, setPhase] = useState<ScanPhase>("idle");
  const [result, setResult] = useState<PublicScanResult | null>(null);
  const [errorKind, setErrorKind] = useState<ScanErrorKind | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [allowance, setAllowance] = useState<PublicScanAllowance | null>(null);

  // One controller for the whole scan so leaving the page cancels both the
  // upload and every poll that follows it.
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const refreshAllowance = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/public-scan/allowance`);
      if (!res.ok) return;
      const body: Envelope<PublicScanAllowance> = await res.json();
      setAllowance(body.data);
    } catch {
      // The counter is a courtesy. If it cannot be read the page simply does
      // not show it, rather than blocking the upload.
    }
  }, []);

  useEffect(() => {
    void refreshAllowance();
  }, [refreshAllowance]);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("idle");
    setResult(null);
    setErrorKind(null);
  }, []);

  const start = useCallback(
    async (file: File, turnstileToken: string | null) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setResult(null);
      setErrorKind(null);
      setRetrying(false);
      setPhase("uploading");

      try {
        const form = new FormData();
        form.append("file", file);

        const res = await fetch(`${API_BASE_URL}/public-scan`, {
          method: "POST",
          body: form,
          signal: controller.signal,
          headers: turnstileToken
            ? { "X-Turnstile-Token": turnstileToken }
            : undefined
        });

        if (!res.ok) {
          setErrorKind(errorKindFor(res.status));
          setPhase("error");
          void refreshAllowance();
          return;
        }

        const body: Envelope<{ scanId: string }> = await res.json();
        setPhase("scanning");
        void refreshAllowance();
        await poll(body.data.scanId, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        setErrorKind("generic");
        setPhase("error");
      }

      async function poll(scanId: string, signal: AbortSignal) {
        const deadline = Date.now() + POLL_TIMEOUT_MS;
        let started = false;
        let lostPolls = 0;

        while (Date.now() < deadline) {
          await new Promise((resolve) =>
            setTimeout(resolve, POLL_INTERVAL_MS)
          );
          if (signal.aborted) return;

          const res = await fetch(
            `${API_BASE_URL}/public-scan/${scanId}`,
            { signal }
          ).catch(() => null);
          if (signal.aborted) return;
          // The scan runs on the server: one lost request says nothing about it.
          if (!res || (!res.ok && res.status !== 404)) {
            if (++lostPolls < MAX_LOST_POLLS) continue;
            break;
          }
          lostPolls = 0;
          if (!res.ok) {
            setErrorKind("scan_failed");
            setPhase("error");
            return;
          }

          const body: Envelope<PublicScanStatus> = await res.json();
          if (body.data.state === "running") started = true;
          // Back in the queue after running: the server is about to try again.
          if (body.data.state === "pending" && started) setRetrying(true);
          if (body.data.state === "done" && body.data.result) {
            setResult(body.data.result);
            setPhase("done");
            return;
          }
          if (body.data.state === "failed") {
            setErrorKind("scan_failed");
            setPhase("error");
            return;
          }
        }

        // The scan may still finish server-side, but the visitor needs an answer
        // rather than an endless spinner.
        setErrorKind("scan_failed");
        setPhase("error");
      }
    },
    [refreshAllowance]
  );

  return { phase, result, errorKind, retrying, allowance, start, reset };
}
