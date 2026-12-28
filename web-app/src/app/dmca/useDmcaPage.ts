"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import type {
  DmcaFormItem,
  DmcaNoticeGeneratedContent,
  DmcaNoticeGet,
  DmcaPlatformGet,
} from "@vigilart/shared/types";
import {
  createDmcaNotice,
  createDmcaProfile,
  fetchDmcaPlatforms,
  fetchDmcaProfile,
  fetchUserDmcaNotices,
  generateDmcaNotice,
  updateDmcaNotice,
  updateDmcaNoticeStatus,
  updateDmcaProfile,
} from "./api";
import { useAuth } from "@/src/components/contexts/authContext";
import {
  EMPTY_PROFILE,
  clearPreselectedInfringingUrls,
  createDefaultValueForItems,
  deepClone,
  findInfringingRepeaters,
  hydrateProfileInPayload,
  parseArtworkPrefill,
  setAtPath,
  type JsonLike,
  type PathPart,
  type ProfileFormState,
  findInvalidFields,
  findPayloadText,
  isValidEmail,
} from "./dmca-form-utils";

export function useDmcaPage() {
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const artworkPrefillParam = searchParams.get("prefill") ?? "";
  const artworkPrefill = useMemo(() => parseArtworkPrefill(artworkPrefillParam), [artworkPrefillParam]);

  const initializedPayloadKeyRef = useRef<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const [platforms, setPlatforms] = useState<DmcaPlatformGet[]>([]);
  const [selectedPlatformSlug, setSelectedPlatformSlug] = useState<string>("");
  // Errors stay hidden until the first attempt to prepare, then follow the
  // payload live so each one clears as soon as its field is filled.
  const [showValidation, setShowValidation] = useState(false);
  const [showProfileValidation, setShowProfileValidation] = useState(false);

  const [profileForm, setProfileForm] = useState<ProfileFormState>(EMPTY_PROFILE);
  const [savedProfile, setSavedProfile] = useState<ProfileFormState>(EMPTY_PROFILE);
  const [profileExists, setProfileExists] = useState(false);

  const [noticesByPlatform, setNoticesByPlatform] = useState<Record<string, DmcaNoticeGet>>({});
  const [activeNotice, setActiveNotice] = useState<DmcaNoticeGet | null>(null);
  const [generatedContent, setGeneratedContent] = useState<DmcaNoticeGeneratedContent | null>(null);

  const [allNotices, setAllNotices] = useState<DmcaNoticeGet[]>([]);

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [formPayload, setFormPayload] = useState<JsonLike>({});
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [preparingNotice, setPreparingNotice] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [copiedField, setCopiedField] = useState<"subject" | "body" | null>(null);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [submittingStatus, setSubmittingStatus] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const activeNoticeIdRef = useRef<string | null>(null);
  activeNoticeIdRef.current = activeNotice?.id ?? null;
  const generationRef = useRef(0);

  // Steps have very different heights: without this, step 3 opens halfway down.
  const goToStep = (step: 1 | 2 | 3) => {
    setCurrentStep(step);
    window.scrollTo({ top: 0 });
  };

  const selectedPlatform = useMemo(
    () => platforms.find((platform) => platform.slug === selectedPlatformSlug) ?? null,
    [platforms, selectedPlatformSlug],
  );

  const detectedInfringingUrls = useMemo(() => {
    const uniqueUrls = new Set((artworkPrefill.infringingUrls || []).filter(Boolean));
    return Array.from(uniqueUrls);
  }, [artworkPrefill.infringingUrls]);

  const infringingRepeaters = useMemo(() => {
    if (!selectedPlatform) return [];
    return findInfringingRepeaters(selectedPlatform.formSchema as any);
  }, [selectedPlatform]);

  useEffect(() => {
    if (authLoading) return;

    if (!user?.id) {
      toast.error(t("dmca_page.not_authenticated"));
      setLoading(false);
      return;
    }

    const resolvedUserId = user.id;
    setUserId(resolvedUserId);

    const loadData = async () => {
      try {
        const [platformsRes, profileRes, noticesRes] = await Promise.allSettled([
          fetchDmcaPlatforms(),
          fetchDmcaProfile(resolvedUserId),
          fetchUserDmcaNotices(resolvedUserId),
        ]);

        if (platformsRes.status === "fulfilled") {
          const allPlatforms = platformsRes.value;
          setPlatforms(allPlatforms);
          setSelectedPlatformSlug((prev) => prev || (allPlatforms.length > 0 ? allPlatforms[0].slug : null));
        } else {
          toast.error(
            platformsRes.reason instanceof Error ? platformsRes.reason.message : t("dmca_page.failed_to_load"),
          );
        }

        if (profileRes.status === "fulfilled") {
          const profile = profileRes.value;
          if (profile) {
            setProfileExists(true);
            const loadedProfile: ProfileFormState = {
              fullName: profile.fullName || "",
              street: profile.street || "",
              aptSuite: profile.aptSuite || "",
              city: profile.city || "",
              postalCode: profile.postalCode || "",
              country: profile.country || "",
              email: profile.email || "",
              phone: profile.phone || "",
              signature: profile.signature || "",
            };
            setProfileForm(loadedProfile);
            setSavedProfile(loadedProfile);
          }
        } else {
          toast.error(
            profileRes.reason instanceof Error ? profileRes.reason.message : t("dmca_page.failed_to_load"),
          );
        }

        if (noticesRes.status === "fulfilled") {
          const userNotices = noticesRes.value;
          setAllNotices(userNotices);

          const mapped = userNotices.reduce<Record<string, DmcaNoticeGet>>((acc, notice) => {
            const existing = acc[notice.dmcaPlatformSlug];
            if (!existing) {
              acc[notice.dmcaPlatformSlug] = notice;
              return acc;
            }

            const existingDate = new Date(existing.updatedAt).getTime();
            const currentDate = new Date(notice.updatedAt).getTime();
            if (currentDate > existingDate) acc[notice.dmcaPlatformSlug] = notice;
            return acc;
          }, {});

          setNoticesByPlatform(mapped);
        } else {
          toast.error(
            noticesRes.reason instanceof Error ? noticesRes.reason.message : t("dmca_page.failed_to_load"),
          );
        }

        setDataLoaded(true);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("dmca_page.failed_to_load"));
        setDataLoaded(true);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [authLoading, t, user?.id]);

  useEffect(() => {
    return () => {
      initializedPayloadKeyRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selectedPlatform || !dataLoaded) return;

    const initializationKey = `${selectedPlatform.slug}::${artworkPrefillParam}`;
    if (initializedPayloadKeyRef.current === initializationKey) return;

    const emptyPayload = createDefaultValueForItems(selectedPlatform.formSchema as any, artworkPrefill);
    setActiveNotice(null);
    setGeneratedContent(null);
    setShowValidation(false);
    setFormPayload(
      clearPreselectedInfringingUrls(hydrateProfileInPayload(emptyPayload, profileForm), infringingRepeaters),
    );
    initializedPayloadKeyRef.current = initializationKey;
  }, [artworkPrefillParam, artworkPrefill, dataLoaded, infringingRepeaters, profileForm, selectedPlatform]);

  const handleProfileChange = (key: keyof ProfileFormState, value: string) => {
    setProfileForm((prev) => ({ ...prev, [key]: value }));
  };

  const saveProfileAndContinue = async () => {
    if (!userId) return;
    const unchanged = (Object.keys(profileForm) as (keyof ProfileFormState)[])
      .every((key) => profileForm[key] === savedProfile[key]);
    if (unchanged) {
      goToStep(2);
      return;
    }
    if (profileForm.email.trim() !== "" && !isValidEmail(profileForm.email)) {
      setShowProfileValidation(true);
      toast.error(t("dmca_page.invalid_email"));
      document.getElementById("dmca-profile-email")?.focus();
      return;
    }
    setSavingProfile(true);

    try {
      const payload = {
        fullName: profileForm.fullName,
        street: profileForm.street,
        aptSuite: profileForm.aptSuite || null,
        city: profileForm.city,
        postalCode: profileForm.postalCode,
        country: profileForm.country,
        email: profileForm.email,
        phone: profileForm.phone,
        signature: profileForm.signature,
      };

      if (profileExists) await updateDmcaProfile(payload, userId);
      else {
        await createDmcaProfile(payload, userId);
        setProfileExists(true);
      }

      const nextProfile: ProfileFormState = {
        fullName: payload.fullName,
        street: payload.street,
        aptSuite: payload.aptSuite || "",
        city: payload.city,
        postalCode: payload.postalCode,
        country: payload.country,
        email: payload.email,
        phone: payload.phone,
        signature: payload.signature,
      };

      setFormPayload((current) => hydrateProfileInPayload(deepClone(current), nextProfile));
      setSavedProfile(nextProfile);
      toast.success(t("dmca_page.profile_saved"));
      goToStep(2);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("dmca_page.profile_save_failed"));
    } finally {
      setSavingProfile(false);
    }
  };

  const prepareNoticeAndContinue = async () => {
    if (!userId || !selectedPlatform) return;

    const invalid = Object.keys(findInvalidFields(selectedPlatform.formSchema as DmcaFormItem[], formPayload));
    if (invalid.length > 0) {
      setShowValidation(true);
      toast.error(t("dmca_page.fields_to_fix", { count: invalid.length }));
      // After the error styles render, bring the first problem into view.
      requestAnimationFrame(() => {
        const firstField = document.getElementById(`dmca-${invalid[0]}`);
        firstField?.scrollIntoView({ behavior: "smooth", block: "center" });
        firstField?.focus({ preventScroll: true });
      });
      return;
    }

    setPreparingNotice(true);

    try {
      // The request on screen first: it may be an older draft than the platform's latest.
      const currentNotice = activeNotice?.dmcaPlatformSlug === selectedPlatform.slug
        ? activeNotice
        : noticesByPlatform[selectedPlatform.slug];
      const canUpdateCurrent = currentNotice && currentNotice.status !== "SUBMITTED";

      const prepared = canUpdateCurrent
        ? await updateDmcaNotice(currentNotice.id, {
            dmcaPlatformSlug: selectedPlatform.slug,
            payload: formPayload,
            userId,
          })
        : await createDmcaNotice({
            dmcaPlatformSlug: selectedPlatform.slug,
            payload: formPayload,
            userId,
            artworkId: artworkPrefill.artworkId ?? null,
          });

      setActiveNotice(prepared);
      setNoticesByPlatform((prev) => ({ ...prev, [selectedPlatform.slug]: prepared }));
      setAllNotices((prev) => {
        const idx = prev.findIndex((n) => n.id === prepared.id);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = prepared;
          return updated;
        }
        return [prepared, ...prev];
      });
      setGeneratedContent(null);
      toast.success(t("dmca_page.notice_prepared"));
      goToStep(3);
      // Not awaited: step 3 shows its own progress, and a retry button on failure.
      void generateContent(prepared.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("dmca_page.notice_prepare_failed"));
    } finally {
      setPreparingNotice(false);
    }
  };

  const generateContent = async (noticeId: string) => {
    const generation = ++generationRef.current;
    setGenerating(true);
    try {
      const generated = await generateDmcaNotice(noticeId);
      // The artist may have opened or edited another request in the meantime.
      if (generationRef.current !== generation || activeNoticeIdRef.current !== noticeId) return;
      setGeneratedContent(generated);
    } catch (error) {
      if (generationRef.current !== generation || activeNoticeIdRef.current !== noticeId) return;
      toast.error(error instanceof Error ? error.message : t("dmca_page.content_generation_failed"));
    } finally {
      if (generationRef.current === generation) setGenerating(false);
    }
  };

  const handleGenerate = async () => {
    if (!activeNotice) {
      toast.error(t("dmca_page.prepare_notice_first"));
      return;
    }
    await generateContent(activeNotice.id);
  };

  const copyToClipboard = async (value: string, kind: "subject" | "body") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(kind);
      setTimeout(() => setCopiedField(null), 1200);
    } catch {
      toast.error(t("dmca_page.copy_failed"));
    }
  };

  const updatePath = (path: PathPart[], value: JsonLike) => {
    setFormPayload((prev) => setAtPath(prev, path, value));
  };

  const handleLoadNotice = (notice: DmcaNoticeGet) => {
    if (notice.payload) {
      setFormPayload(deepClone(notice.payload as JsonLike));
      setActiveNotice(notice);
      setGeneratedContent(null);
      setSelectedPlatformSlug(notice.dmcaPlatformSlug);
      initializedPayloadKeyRef.current = `${notice.dmcaPlatformSlug}::${artworkPrefillParam}`;
      setCurrentStep(3);
      toast.success(t("dmca_page.notice_loaded"));
      setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 100);
    }
  };

  const startNewReport = async () => {
    setActiveNotice(null);
    setGeneratedContent(null);
    setFormPayload({});
    initializedPayloadKeyRef.current = null;
    setCurrentStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (userId) {
      try {
        const freshNotices = await fetchUserDmcaNotices(userId);
        setAllNotices(freshNotices);

        const mapped = freshNotices.reduce<Record<string, DmcaNoticeGet>>((acc, notice) => {
          const existing = acc[notice.dmcaPlatformSlug];
          if (!existing) {
            acc[notice.dmcaPlatformSlug] = notice;
            return acc;
          }
          const existingDate = new Date(existing.updatedAt).getTime();
          const currentDate = new Date(notice.updatedAt).getTime();
          if (currentDate > existingDate) acc[notice.dmcaPlatformSlug] = notice;
          return acc;
        }, {});
        setNoticesByPlatform(mapped);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("dmca_page.failed_to_load"));
      }
    }
  };

  const handleMarkSubmitted = async () => {
    if (!activeNotice) return;
    setSubmittingStatus(true);

    try {
      const updated = await updateDmcaNoticeStatus(activeNotice.id, "SUBMITTED");
      setActiveNotice(updated);
      setNoticesByPlatform((prev) => ({ ...prev, [updated.dmcaPlatformSlug]: updated }));
      setAllNotices((prev) => {
        const idx = prev.findIndex((n) => n.id === updated.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = updated;
          return copy;
        }
        return [updated, ...prev];
      });
      toast.success(t("dmca_page.status_updated"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("dmca_page.status_update_failed"));
    } finally {
      setSubmittingStatus(false);
    }
  };

  // "Other" has no address of its own: the artist typed a contact, email or link.
  // Without either, the server puts a placeholder text in place of the address.
  const typedContact = findPayloadText((activeNotice?.payload ?? {}) as JsonLike, "dmca_contact") ?? "";
  const recipientEmail =
    [generatedContent?.email.to ?? "", typedContact].find((value) => isValidEmail(value)) ?? null;
  const platformFormUrl =
    selectedPlatform?.dmcaUrl || (/^https?:\/\//i.test(typedContact) ? typedContact : null);
  const platformName =
    findPayloadText((activeNotice?.payload ?? {}) as JsonLike, "platform_name") ?? selectedPlatform?.displayName ?? "";
  const mailtoHref = generatedContent && recipientEmail
    ? `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
        generatedContent.email.subject,
      )}&body=${encodeURIComponent(generatedContent.email.body)}`
    : "";

  const invalidFields = useMemo(
    () =>
      showValidation && selectedPlatform
        ? findInvalidFields(selectedPlatform.formSchema as DmcaFormItem[], formPayload)
        : {},
    [showValidation, selectedPlatform, formPayload],
  );
  const profileEmailInvalid =
    showProfileValidation && profileForm.email.trim() !== "" && !isValidEmail(profileForm.email);

  return {
    t,
    artworkPrefill,
    platforms,
    selectedPlatformSlug,
    setSelectedPlatformSlug,
    profileForm,
    profileExists,
    savingProfile,
    noticesByPlatform,
    activeNotice,
    generatedContent,
    allNotices,
    currentStep,
    goToStep,
    formPayload,
    loading,
    preparingNotice,
    generating,
    copiedField,
    dataLoaded,
    selectedPlatform,
    detectedInfringingUrls,
    handleProfileChange,
    saveProfileAndContinue,
    prepareNoticeAndContinue,
    invalidFields,
    profileEmailInvalid,
    handleGenerate,
    copyToClipboard,
    updatePath,
    handleLoadNotice,
    startNewReport,
    handleMarkSubmitted,
    submittingStatus,
    mailtoHref,
    recipientEmail,
    platformFormUrl,
    platformName,
  };
}
