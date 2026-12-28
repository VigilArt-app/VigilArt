"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ExternalLink,
  Images,
  Instagram,
  RotateCcw,
  ShoppingCart
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/button";
import { FileDropzone, type DroppedFile } from "../../upload/FileDropzone";
import { usePublicScan, type ScanErrorKind } from "../../../hooks/usePublicScan";
import { ScanSweep } from "./scan-sweep";
import { Turnstile } from "./turnstile";
import { isPublicScanDisabled } from "./scan-availability";
import { TURNSTILE_SITE_KEY } from "../../../config";
import type { PublicScanResult } from "@vigilart/shared";
import { RestrictedMatch } from "../../matches/RestrictedMatch";

// recharts is around 100 kB. A visitor who never runs a scan never sees a
// chart, so it must not sit in the landing page's first load.
const CategoryBreakdown = dynamic(
  () =>
    import("../../matches/CategoryBreakdown").then((m) => m.CategoryBreakdown),
  { ssr: false }
);

// The renewal date is a calendar day: formatted in UTC so it does not move to
// the day before for visitors west of Greenwich.
const formatResumeDate = (day: string, language: string): string =>
  new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "long",
    timeZone: "UTC"
  }).format(new Date(`${day}T00:00:00Z`));

export const ScanPanel = (): React.JSX.Element => {
  const { t, i18n } = useTranslation();
  const { phase, result, errorKind, retrying, allowance, start, reset } =
    usePublicScan();
  const [picked, setPicked] = useState<DroppedFile | null>(null);
  const [localError, setLocalError] = useState<ScanErrorKind | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // Counts spent bot-check tokens so the widget mints a fresh one; a Turnstile
  // token is single-use and the second scan would be rejected otherwise.
  const [tokensSpent, setTokensSpent] = useState(0);
  const previewRef = useRef<string | null>(null);

  const busy = phase === "uploading" || phase === "scanning";
  // Also after a failed attempt: a 503 is not proof of a pause, but the
  // allowance re-read after every failure is.
  const paused =
    allowance?.paused === true && (phase === "idle" || phase === "error");
  // The picture is kept, so one click scans it again. Not after a refused file
  // or a used-up allowance: the same request would be refused again.
  const noScanLeft = allowance?.remaining === 0;
  const canRetry =
    phase === "error" &&
    !noScanLeft &&
    (errorKind === "scan_failed" ||
      errorKind === "generic" ||
      errorKind === "bot_check");
  const budgetSpent = noScanLeft && phase === "idle";

  const errorMessage = useMemo(() => {
    const kind = localError ?? errorKind;
    if (!kind) return null;
    const messages: Record<ScanErrorKind, string> = {
      wrong_type: t("landing_page.upload.error_wrong_type"),
      too_large: t("landing_page.upload.error_too_large"),
      bot_check: t("landing_page.upload.error_bot_check"),
      rate_limited: t("landing_page.upload.error_rate_limited"),
      scan_failed: t("landing_page.upload.error_scan_failed"),
      generic: t("landing_page.upload.error_generic")
    };
    return messages[kind];
  }, [localError, errorKind, t]);

  const onFilesAdded = useCallback((files: DroppedFile[]) => {
    const next = files[0];
    if (!next) return;
    setLocalError(null);
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = next.preview;
    setPicked(next);
  }, []);

  const onScan = useCallback(async () => {
    if (!picked) return;
    setTokensSpent((count) => count + 1);
    // Single use: left in place, a quick retry would send it again and be refused.
    setTurnstileToken(null);
    // FileDropzone already compressed it on the way in.
    await start(picked.file, turnstileToken);
  }, [picked, turnstileToken, start]);

  const onStartOver = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPicked(null);
    setLocalError(null);
    reset();
  }, [reset]);

  // The page is card-coloured, so a panel of the same fill would vanish into
  // it. Separation comes from the border and shadow, as on the login panel.
  //
  // One fixed height in every state from `lg` up: the hero row is centred, so a
  // panel that grows with its content drags the headline beside it upwards.
  // 24rem is roughly what the idle state wants on its own, so the card stays
  // compact and the result scrolls inside it rather than the reverse.
  // Below `lg` the columns are stacked and nothing sits beside it, so it grows
  // naturally there.
  const shell =
    "flex flex-col rounded-xl border bg-accent p-6 shadow-sm lg:h-96";

  // No sign-up link: an account cannot scan either until the quota renews.
  if (paused) {
    return (
      <div className={`${shell} justify-center`}>
        <p className="font-medium">
          {allowance?.resumesOn
            ? t("landing_page.upload.paused_title", {
                date: formatResumeDate(allowance.resumesOn, i18n.language)
              })
            : t("landing_page.upload.paused_title_undated")}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("landing_page.upload.paused_body")}
        </p>
      </div>
    );
  }

  if (budgetSpent) {
    return (
      <div className={`${shell} justify-center`}>
        <p className="font-medium">
          {t("landing_page.upload.budget_spent_title")}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("landing_page.upload.budget_spent_body")}
        </p>
        <Button asChild className="mt-5 w-full">
          <Link href="/sign-up">
            {t("landing_page.upload.create_account")}
          </Link>
        </Button>
      </div>
    );
  }

  if (phase === "done" && result) {
    const hidden = result.totalMatches - result.matches.length;
    return (
      <div className={shell}>
        {/* min-h-0 is what lets a flex child actually shrink and scroll; without
            it the child keeps its content height and the panel overflows. */}
        <div className="min-h-0 flex-1 overflow-y-auto">
        {result.totalMatches === 0 ? (
          <>
            <p className="font-medium">
              {t("landing_page.result.no_matches_title")}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("landing_page.result.no_matches_body")}
            </p>
            {/* Only here: a visitor reads zero results as proof of no reuse. */}
            <p className="mt-2 text-sm text-muted-foreground">
              {t("scan_coverage.result_note")}
            </p>
          </>
        ) : (
          <div className="space-y-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold">{result.totalMatches}</span>
              <span className="text-sm text-muted-foreground">
                {t("dashboard_page.statistics.total_matches", "total matches")}
              </span>
            </div>

            {/* A stacked strip rather than the donut: on a card this size a
                donut pushes every match link out of view, and the links are
                what prove the reposts are real. The strip still gives the
                legend's colour something to key against. */}
            <CategoryBreakdown
              totalMatches={result.totalMatches}
              categoryDistribution={result.categories}
              variant="bar"
            />

            <ul className="space-y-3 pt-2">
              {result.matches.map((match) => (
                <li key={match.url}>
                  <MatchRow match={match} />
                </li>
              ))}
            </ul>

            <p className="text-xs text-muted-foreground">
              {t("landing_page.result.a_match_is_a_lead")}
            </p>
          </div>
        )}
        </div>

        {hidden > 0 && (
          // Pinned below the scrolling region. The label carries a count, so it
          // is long in both languages and the Button base sets nowrap; left
          // alone it is clipped at 390px rather than wrapping.
          <Button
            asChild
            className="mt-4 h-auto w-full shrink-0 whitespace-normal py-2.5 text-center"
          >
            <Link href="/sign-up">
              {t("landing_page.result.see_the_rest", { count: hidden })}
            </Link>
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 w-full shrink-0"
          onClick={onStartOver}
        >
          <RotateCcw aria-hidden="true" />
          {t("landing_page.upload.change_file")}
        </Button>
      </div>
    );
  }

  if (busy && picked) {
    return (
      <div className={`${shell} justify-center`}>
        <ScanSweep src={picked.preview} alt={picked.file.name} />
        <p className="mt-4 font-medium" role="status" aria-live="polite">
          {t("landing_page.upload.scanning")}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {retrying
            ? t("landing_page.upload.retrying_note")
            : t("landing_page.upload.scanning_note")}
        </p>
      </div>
    );
  }

  return (
    <div className="relative">
      {!picked && (
        <div className="mb-4 flex flex-wrap justify-center gap-2 lg:contents">
          <ScanContextLabel className="lg:-left-3 lg:top-8 xl:-left-8">
            <Instagram className="size-4 text-primary" aria-hidden="true" />
            {t("landing_page.upload.context_social_media")}
          </ScanContextLabel>
          <ScanContextLabel className="lg:-right-3 lg:top-36 xl:-right-8">
            <ShoppingCart className="size-4 text-primary" aria-hidden="true" />
            {t("landing_page.upload.context_marketplace")}
          </ScanContextLabel>
          <ScanContextLabel className="lg:-left-3 lg:-bottom-5 xl:-left-8">
            <Images className="size-4 text-primary" aria-hidden="true" />
            {t("landing_page.upload.context_art_platforms")}
          </ScanContextLabel>
        </div>
      )}

      <div className={shell}>
        {picked ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-input p-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- object URL
                of a file the visitor just picked; next/image cannot optimise a
                blob. */}
            <img
              src={picked.preview}
              alt={picked.file.name}
              // Smaller next to an error: the panel height is fixed on desktop.
              className={`mx-auto w-auto rounded-sm ${errorMessage ? "max-h-40 lg:max-h-20" : "max-h-40"}`}
            />
            <Button
              variant="link"
              size="sm"
              className="mt-3"
              onClick={onStartOver}
            >
              {t("landing_page.upload.change_file")}
            </Button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col justify-center">
            <FileDropzone
              onFilesAdded={onFilesAdded}
              multiple={false}
              inputId="public-scan-file"
            />
          </div>
        )}

        {errorMessage && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {errorMessage}
            {phase === "error" && errorKind === "scan_failed" && (
              <>
                {" "}
                {t(canRetry
                  ? "landing_page.upload.retry_same_image"
                  : "landing_page.upload.budget_spent_title")}
              </>
            )}
          </p>
        )}

        <Turnstile onToken={setTurnstileToken} resetSignal={tokensSpent} />

        <Button
          className="mt-4 w-full shrink-0"
          disabled={noScanLeft || isPublicScanDisabled({
            hasFile: Boolean(picked),
            busy,
            turnstileRequired: TURNSTILE_SITE_KEY !== null,
            turnstileToken
          })}
          onClick={onScan}
        >
          {canRetry
            ? t("landing_page.upload.retry")
            : t("landing_page.upload.scan_button")}
        </Button>

        <p className="mt-4 shrink-0 text-sm text-muted-foreground">
          {t("landing_page.upload.deleted_after")}
        </p>
      </div>
    </div>
  );
};

const ScanContextLabel = ({
  children,
  className
}: {
  children: React.ReactNode;
  className: string;
}) => (
  <div
    className={`landing-context-reveal flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium whitespace-nowrap shadow-sm lg:absolute lg:z-10 ${className}`}
  >
    {children}
  </div>
);

const MatchRow = ({
  match,
}: {
  match: PublicScanResult["matches"][number];
}): React.JSX.Element => {
  const { t } = useTranslation();
  const title = match.pageTitle || match.url;

  // Public flagged results remain non-navigable even after explicit reveal.
  if (match.unsafeDomain) {
    return (
      <RestrictedMatch unsafeDomain resetKey={JSON.stringify(match)}>
      <div className="text-sm">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
          {match.websiteName}
          <span className="text-[11px] font-normal text-muted-foreground">
            {t("landing_page.result.unsafe_not_linked")}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-muted-foreground">
          {title}
        </span>
      </div>
      </RestrictedMatch>
    );
  }

  return (
    <a
      href={match.url}
      target="_blank"
      // nofollow on top of the usual pair: this page is public, and it should
      // not pass ranking to a site reposting someone's work.
      rel="noopener noreferrer nofollow"
      className="group block rounded-sm text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <span className="flex items-center gap-1.5 font-medium group-hover:underline">
        {match.websiteName}
        <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
      </span>
      <span className="mt-0.5 block truncate text-muted-foreground">
        {title}
      </span>
    </a>
  );
};
