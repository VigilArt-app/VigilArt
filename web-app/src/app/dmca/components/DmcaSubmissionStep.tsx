"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import type { TFunction } from "i18next";
import type { DmcaNoticeGeneratedContent, DmcaNoticeGet, DmcaPlatformGet } from "@vigilart/shared/types";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";

type DmcaSubmissionStepProps = {
  activeNotice: DmcaNoticeGet | null;
  copiedField: "subject" | "body" | null;
  generatedContent: DmcaNoticeGeneratedContent | null;
  generating: boolean;
  mailtoHref: string;
  selectedPlatform: DmcaPlatformGet | null;
  submittingStatus: boolean;
  t: TFunction;
  onBack: () => void;
  onCopyToClipboard: (value: string, kind: "subject" | "body") => void;
  onGenerate: () => void;
  onMarkSubmitted: () => void;
  onStartNew: () => void;
};

export function DmcaSubmissionStep({
  activeNotice,
  copiedField,
  generatedContent,
  generating,
  mailtoHref,
  selectedPlatform,
  submittingStatus,
  t,
  onBack,
  onCopyToClipboard,
  onGenerate,
  onMarkSubmitted,
  onStartNew,
}: DmcaSubmissionStepProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const isSubmitted = activeNotice?.status === "SUBMITTED";

  return (
    <div className="rounded-xl border p-4 sm:p-8 space-y-6">
      <div>
        <h2 className="text-2xl font-bold">{t("dmca_page.send_title")}</h2>
        <p className="text-muted-foreground mt-2">{t("dmca_page.send_subtitle")}</p>
      </div>

      {selectedPlatform && (
        <div className="space-y-4">
          <div className="rounded-lg border p-4 space-y-3">
            {selectedPlatform.dmcaUrl ? (
              <Button size="lg" asChild className="w-full text-base h-auto min-h-11 whitespace-normal py-2">
                <a href={selectedPlatform.dmcaUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-5 mr-2" />
                  {t("dmca_page.open_platform_form")}
                </a>
              </Button>
            ) : (
              <div className="p-3 bg-muted rounded-md">
                <p className="text-sm text-muted-foreground">{t("dmca_page.platform_form_url_unavailable")}</p>
              </div>
            )}
          </div>

          {generatedContent ? (
            <div className="space-y-4">
              <p className="font-medium" role="status">{t("dmca_page.email_ready")}</p>
              <div className="rounded-lg border-2 border-dashed p-4 space-y-3">
                <div>
                  <p className="font-semibold text-sm text-muted-foreground">{t("dmca_page.email_to")}</p>
                  <p className="text-foreground font-mono text-sm">{generatedContent.email.to}</p>
                </div>
                <div>
                  <p className="font-semibold text-sm text-muted-foreground">{t("dmca_page.email_subject")}</p>
                  <p className="text-foreground text-sm break-words">{generatedContent.email.subject}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Button size="lg"
                  variant="outline"
                  onClick={() => onCopyToClipboard(generatedContent.email.subject, "subject")}
                  className="gap-2 text-base"
                >
                  {/* Text in its own element: browser translation swaps bare text nodes, and React then crashes when it inserts the icon next to them. */}
                  {copiedField === "subject" ? <Check className="size-5" /> : <Copy className="size-5" />}
                  <span>{t("dmca_page.copy_subject")}</span>
                </Button>
                <Button size="lg"
                  variant="outline"
                  onClick={() => onCopyToClipboard(generatedContent.email.body, "body")}
                  className="gap-2 text-base"
                >
                  {copiedField === "body" ? <Check className="size-5" /> : <Copy className="size-5" />}
                  <span>{t("dmca_page.copy_body")}</span>
                </Button>
              </div>

              <Button size="lg" asChild variant="outline" className="w-full text-base h-auto min-h-11 whitespace-normal py-2">
                <a href={mailtoHref} className="gap-2">
                  ✉️ {t("dmca_page.open_mail_app")}
                </a>
              </Button>

              <Button size="lg" asChild className="w-full gap-2 text-base h-auto min-h-11 whitespace-normal py-2">
                <a href={generatedContent.pdf.url} target="_blank" rel="noopener noreferrer">
                  📄 {t("dmca_page.download_pdf")}
                </a>
              </Button>
            </div>
          ) : (
            <div className="rounded-lg border p-4">
              <p className="text-sm">{t("dmca_page.generate_notice_first")}</p>
              <Button size="lg" onClick={onGenerate} disabled={generating || !activeNotice} className="mt-3 gap-2 text-base">
                {generating && <Loader2 className="size-5 animate-spin" />}
                <span>{t("dmca_page.generate_content")}</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {activeNotice && !isSubmitted && (
        <div className="rounded-lg border border-warning/30 bg-warning-muted p-4">
          <p className="text-sm mb-3">{t("dmca_page.mark_submitted_warning")}</p>
          <Button size="lg"
            variant="outline"
            onClick={() => setConfirmOpen(true)}
            disabled={submittingStatus}
            className="gap-2 text-base h-auto min-h-11 whitespace-normal py-2"
          >
            {submittingStatus && <Loader2 className="size-5 animate-spin" />}
            <span>{t("dmca_page.mark_submitted")}</span>
          </Button>
        </div>
      )}

      {/* Long French labels: buttons wrap their text and the row wraps on phones. */}
      <div className="flex flex-wrap gap-3 justify-between pt-4">
        <Button className="text-base" size="lg" variant="outline" onClick={onBack} disabled={isSubmitted}>
          ← {t("dmca_page.back")}
        </Button>
        <Button size="lg" onClick={onStartNew} className="gap-2 text-base">
          {t("dmca_page.start_new_report")}
        </Button>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("dmca_page.confirm_submit_title")}</DialogTitle>
            <DialogDescription>{t("dmca_page.confirm_submit_description")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button className="text-base" size="lg" variant="outline" onClick={() => setConfirmOpen(false)}>
              {t("dmca_page.cancel")}
            </Button>
            <Button className="text-base" size="lg"
              onClick={() => {
                setConfirmOpen(false);
                onMarkSubmitted();
              }}
              disabled={submittingStatus}
            >
              {submittingStatus && <Loader2 className="size-5 animate-spin mr-2" />}
              <span>{t("dmca_page.confirm_submit")}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}