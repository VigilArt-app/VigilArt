"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink, FileText, Loader2, Mail } from "lucide-react";
import type { TFunction } from "i18next";
import type { DmcaNoticeGeneratedContent, DmcaNoticeGet } from "@vigilart/shared/types";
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
  recipientEmail: string | null;
  platformFormUrl: string | null;
  platformName: string;
  submittingStatus: boolean;
  t: TFunction;
  onBack: () => void;
  onCopyToClipboard: (value: string, kind: "subject" | "body") => void;
  onGenerate: () => void;
  onMarkSubmitted: () => void;
  onStartNew: () => void;
};

// Long French labels must wrap instead of leaving the screen on a phone.
const WRAPPING_BUTTON_CLASS = "h-auto min-h-11 whitespace-normal gap-2 py-2 text-base";

const SubmissionTask = ({ number, title, children }: { number: number; title: string; children: ReactNode }) => (
  <li className="rounded-lg border p-4 space-y-3">
    <h3 className="text-lg font-semibold">{number}. {title}</h3>
    {children}
  </li>
);

export function DmcaSubmissionStep({
  activeNotice,
  copiedField,
  generatedContent,
  generating,
  mailtoHref,
  recipientEmail,
  platformFormUrl,
  platformName,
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
  // One filled button at a time: show the request, then send it, then start another.
  const sendVariant = generatedContent && !isSubmitted ? "default" : "outline";

  return (
    <div className="rounded-xl border p-4 sm:p-8 space-y-6">
      <div>
        <h2 className="text-2xl font-bold">{t("dmca_page.send_title")}</h2>
        <p className="text-muted-foreground mt-2">{t("dmca_page.send_subtitle")}</p>
      </div>

      <ol className="space-y-4">
        <SubmissionTask number={1} title={t("dmca_page.review_title")}>
          {generatedContent ? (
            <>
              <p role="status">{t("dmca_page.email_ready")}</p>
              <div className="rounded-lg border-2 border-dashed p-4 space-y-3">
                {recipientEmail && (
                  <div>
                    <p className="font-semibold text-sm text-muted-foreground">{t("dmca_page.email_to")}</p>
                    <p className="text-foreground font-mono text-sm break-all">{recipientEmail}</p>
                  </div>
                )}
                <div>
                  <p className="font-semibold text-sm text-muted-foreground">{t("dmca_page.email_subject")}</p>
                  <p className="text-foreground text-sm break-words">{generatedContent.email.subject}</p>
                </div>
                <div>
                  <p className="font-semibold text-sm text-muted-foreground">{t("dmca_page.email_body")}</p>
                  {/* Focusable, so the keyboard can scroll it. */}
                  <p
                    tabIndex={0}
                    className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-foreground text-sm"
                  >
                    {generatedContent.email.body}
                  </p>
                </div>
              </div>
              <Button size="lg" asChild variant="outline" className={WRAPPING_BUTTON_CLASS}>
                <a href={generatedContent.pdf.url} target="_blank" rel="noopener noreferrer">
                  <FileText className="size-5" />
                  {t("dmca_page.download_pdf")}
                </a>
              </Button>
            </>
          ) : (
            <>
              <p>{t("dmca_page.generate_notice_first")}</p>
              <Button size="lg" onClick={onGenerate} disabled={generating || !activeNotice} className={WRAPPING_BUTTON_CLASS}>
                {/* Text in its own element: browser translation swaps bare text nodes, and React then crashes when it inserts the icon next to them. */}
                {generating && <Loader2 className="size-5 animate-spin" />}
                <span>{t("dmca_page.generate_content")}</span>
              </Button>
            </>
          )}
        </SubmissionTask>

        <SubmissionTask number={2} title={t("dmca_page.send_yourself_title")}>
          <p>{t("dmca_page.send_yourself_body")}</p>
          {platformFormUrl ? (
            <Button size="lg" asChild variant={sendVariant} className={WRAPPING_BUTTON_CLASS}>
              <a href={platformFormUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-5" />
                {t("dmca_page.open_platform_form", { platform: platformName })}
              </a>
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">{t(recipientEmail || !generatedContent
                ? "dmca_page.platform_form_url_unavailable"
                : "dmca_page.no_contact")}</p>
          )}
          {/* The message refers to the PDF, and a mailto link cannot attach it. */}
          {recipientEmail && <p className="font-medium">{t("dmca_page.attach_pdf")}</p>}
          {generatedContent && (
            <div className="flex flex-wrap gap-3">
              {recipientEmail && (
                <Button size="lg" asChild variant={platformFormUrl ? "outline" : sendVariant} className={WRAPPING_BUTTON_CLASS}>
                  <a href={mailtoHref}>
                    <Mail className="size-5" />
                    {t("dmca_page.open_mail_app")}
                  </a>
                </Button>
              )}
              <Button
                size="lg"
                variant="outline"
                onClick={() => onCopyToClipboard(generatedContent.email.subject, "subject")}
                className={WRAPPING_BUTTON_CLASS}
              >
                {copiedField === "subject" ? <Check className="size-5" /> : <Copy className="size-5" />}
                <span>{t("dmca_page.copy_subject")}</span>
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => onCopyToClipboard(generatedContent.email.body, "body")}
                className={WRAPPING_BUTTON_CLASS}
              >
                {copiedField === "body" ? <Check className="size-5" /> : <Copy className="size-5" />}
                <span>{t("dmca_page.copy_body")}</span>
              </Button>
            </div>
          )}
        </SubmissionTask>

        <SubmissionTask number={3} title={t("dmca_page.mark_submitted")}>
          {isSubmitted ? (
            <p className="font-medium">{t("dmca_page.status_updated")}</p>
          ) : (
            <>
              <p>{t("dmca_page.mark_submitted_warning")}</p>
              <Button
                size="lg"
                variant="outline"
                onClick={() => setConfirmOpen(true)}
                disabled={submittingStatus || !activeNotice}
                className={WRAPPING_BUTTON_CLASS}
              >
                {submittingStatus && <Loader2 className="size-5 animate-spin" />}
                <span>{t("dmca_page.mark_submitted")}</span>
              </Button>
            </>
          )}
        </SubmissionTask>
      </ol>

      {/* Long French labels: buttons wrap their text and the row wraps on phones. */}
      <div className="flex flex-wrap gap-3 justify-between pt-4">
        <Button className="text-base" size="lg" variant="outline" onClick={onBack} disabled={isSubmitted}>
          ← {t("dmca_page.back")}
        </Button>
        <Button size="lg" variant={isSubmitted ? "default" : "outline"} onClick={onStartNew} className="gap-2 text-base">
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