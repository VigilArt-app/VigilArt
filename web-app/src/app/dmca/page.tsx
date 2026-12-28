"use client";

import { Loader2, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DmcaNoticesHistorySection } from "./components/DmcaNoticesHistorySection";
import { DmcaPreparationStep } from "./components/DmcaPreparationStep";
import { DmcaProfileStep } from "./components/DmcaProfileStep";
import { DmcaStepIndicator } from "./components/DmcaStepIndicator";
import { DmcaSubmissionStep } from "./components/DmcaSubmissionStep";
import { useDmcaPage } from "./useDmcaPage";

export default function DmcaPage() {
  const { t } = useTranslation();
  const dmca = useDmcaPage();

  if (dmca.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">{t("dmca_page.title")}</h1>
        <p className="text-muted-foreground">{t("dmca_page.subtitle")}</p>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning-muted p-4">
        <TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden="true" />
        <p className="text-base">{t("dmca_page.legal_notice")}</p>
      </div>

      <DmcaStepIndicator currentStep={dmca.currentStep} />

      {/* Frozen while a request is in flight: its answer opens the next step, and
          must not land on another platform or another request. */}
      <fieldset
        className="min-w-0 space-y-6"
        disabled={dmca.savingProfile || dmca.preparingNotice || dmca.submittingStatus}
      >
      <DmcaNoticesHistorySection notices={dmca.allNotices} t={t} onLoadNotice={dmca.handleLoadNotice} />

      {dmca.currentStep === 1 && (
        <DmcaProfileStep
          profileForm={dmca.profileForm}
          profileEmailInvalid={dmca.profileEmailInvalid}
          profileExists={dmca.profileExists}
          savingProfile={dmca.savingProfile}
          t={t}
          onProfileChange={dmca.handleProfileChange}
          onSaveAndContinue={dmca.saveProfileAndContinue}
          onSkip={() => dmca.goToStep(2)}
        />
      )}

      {dmca.currentStep === 2 && (
        <DmcaPreparationStep
          platforms={dmca.platforms}
          activeNotice={dmca.activeNotice}
          artworkPrefill={dmca.artworkPrefill}
          detectedInfringingUrls={dmca.detectedInfringingUrls}
          formPayload={dmca.formPayload}
          invalidFields={dmca.invalidFields}
          preparingNotice={dmca.preparingNotice}
          selectedPlatform={dmca.selectedPlatform}
          selectedPlatformSlug={dmca.selectedPlatformSlug}
          t={t}
          onBack={() => dmca.goToStep(1)}
          onPrepareNotice={dmca.prepareNoticeAndContinue}
          onUpdatePath={dmca.updatePath}
          onSelectedPlatformChange={dmca.setSelectedPlatformSlug}
        />
      )}

      {dmca.currentStep === 3 && (
        <DmcaSubmissionStep
          activeNotice={dmca.activeNotice}
          copiedField={dmca.copiedField}
          generatedContent={dmca.generatedContent}
          generating={dmca.generating}
          mailtoHref={dmca.mailtoHref}
          recipientEmail={dmca.recipientEmail}
          platformFormUrl={dmca.platformFormUrl}
          platformName={dmca.platformName}
          submittingStatus={dmca.submittingStatus}
          t={t}
          onBack={() => dmca.goToStep(2)}
          onCopyToClipboard={dmca.copyToClipboard}
          onGenerate={dmca.handleGenerate}
          onMarkSubmitted={dmca.handleMarkSubmitted}
          onStartNew={dmca.startNewReport}
        />
      )}
      </fieldset>
    </div>
  );
}

