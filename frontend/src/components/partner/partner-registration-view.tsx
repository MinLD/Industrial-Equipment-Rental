"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  LoaderCircle,
  Send,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { FormProvider, useForm, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import {
  MultiStepFormLayout,
  type MultiStepFormStep,
} from "@/components/forms/multi-step-form-layout";
import { BusinessInformationStep } from "@/components/partner/business-information-step";
import { ConfirmationStep } from "@/components/partner/confirmation-step";
import { ContactInformationStep } from "@/components/partner/contact-information-step";
import { LegalInformationStep } from "@/components/partner/legal-information-step";
import { Button } from "@/components/ui/button";
import {
  BUSINESS_INFORMATION_FIELDS,
  CONTACT_INFORMATION_FIELDS,
  LEGAL_INFORMATION_FIELDS,
  partnerRegistrationSchema,
  type PartnerRegistrationFormValues,
} from "@/lib/validations/partner-registration";
import { ApiError } from "@/services/api-error";
import { getCurrentUserCitizenId } from "@/services/account-service";
import { getRenterAddresses } from "@/services/renter-address-service";
import {
  registerOrganization,
  updateOrganizationProfile,
  saveOrganizationDraft,
  submitOrganizationDraft,
} from "@/services/organization-service";
import type { CurrentUserData } from "./partner-view";
import type { MediaDocumentReference } from "@/types/media";
import {
  ORGANIZATION_STATUS,
  type OrganizationApplication,
  type OrganizationResponse,
} from "@/types/organization";

const PARTNER_STEP_IDS = ["business", "legal", "contact", "confirmation"] as const;

type PartnerStepId = (typeof PARTNER_STEP_IDS)[number];

type PartnerRegistrationViewProps = {
  initialOrganization?: OrganizationResponse;
  onSubmitted: (organization: OrganizationApplication) => void;
  onCancel?: () => void;
  currentUserData?: CurrentUserData;
};

export function PartnerRegistrationView({
  initialOrganization,
  onSubmitted,
  onCancel,
  currentUserData,
}: PartnerRegistrationViewProps) {
  const t = useTranslations("account");
  const partnerRegistrationSteps = useMemo(
    () =>
      [
        {
          id: "business",
          title: t("partner.registration.steps.business.title"),
          description: t("partner.registration.steps.business.description"),
        },
        {
          id: "legal",
          title: t("partner.registration.steps.legal.title"),
          description: t("partner.registration.steps.legal.description"),
        },
        {
          id: "contact",
          title: t("partner.registration.steps.contact.title"),
          heading: t("partner.registration.steps.contact.heading"),
          description: t("partner.registration.steps.contact.description"),
        },
        {
          id: "confirmation",
          title: t("partner.registration.steps.confirmation.title"),
          heading: t("partner.registration.steps.confirmation.heading"),
          description: t("partner.registration.steps.confirmation.description"),
        },
      ] as const satisfies readonly MultiStepFormStep[],
    [t],
  );
  const [currentStep, setCurrentStep] = useState<PartnerStepId>(
    PARTNER_STEP_IDS[0],
  );
  const [logoPreviewUrl, setLogoPreviewUrl] = useState(initialOrganization?.logoUrl ?? "");
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [licenseDocument, setLicenseDocument] =
    useState<MediaDocumentReference | null>(() =>
      initialOrganization?.businessLicenseDocumentMediaId
        ? {
            mediaId: initialOrganization.businessLicenseDocumentMediaId,
            originalFileName: t("partner.registration.uploadedLicenseFileName"),
            previewUrl: initialOrganization.businessLicenseDocumentUrl ?? "",
          }
        : null,
    );
  const [isUploadingLicense, setIsUploadingLicense] = useState(false);
  const [completedStepIds, setCompletedStepIds] = useState<PartnerStepId[]>([]);
  const [isValidatingStep, setIsValidatingStep] = useState(false);
  const [hasConfirmedInformation, setHasConfirmedInformation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedMissingRequirements, setSubmittedMissingRequirements] =
    useState<string[] | null>(null);
  const missingRequirements =
    submittedMissingRequirements ?? initialOrganization?.missingRequirements ?? [];

  const hasSubmitted = useRef(false);
  const submissionInProgress = useRef(false);
  const isChangingStep = useRef(false);
  const pendingFocus = useRef<keyof PartnerRegistrationFormValues | null>(null);
  const form = useForm<PartnerRegistrationFormValues>({
    defaultValues: {
      contactEmail:
        initialOrganization?.contactEmail || currentUserData?.email || "",
      contactPhone:
        initialOrganization?.contactPhone || currentUserData?.phone || "",
      province:
        initialOrganization?.province || currentUserData?.province || "",
      ward: initialOrganization?.ward ?? "",
      address:
        initialOrganization?.address || currentUserData?.address || "",
      businessLicenseNumber: initialOrganization?.businessLicenseNumber ?? "",
      businessLicenseIssuedDate: initialOrganization?.businessLicenseIssuedDate ?? "",
      businessLicenseIssuedPlace: initialOrganization?.businessLicenseIssuedPlace ?? "",
      businessLicenseDocumentMediaId: initialOrganization?.businessLicenseDocumentMediaId ?? "",
      legalRepresentativeName:
        initialOrganization?.legalRepresentativeName || currentUserData?.fullName || "",
      legalRepresentativeCitizenId:
        currentUserData?.citizenId || "",
      establishedDate: initialOrganization?.establishedDate ?? "",
      logoMediaId: initialOrganization?.logoMediaId ?? "",
      name: initialOrganization?.name ?? "",
      taxCode: initialOrganization?.taxCode ?? "",
      type: 1,
      website: initialOrganization?.website ?? "",
      description: initialOrganization?.description ?? "",
    },
    mode: "onChange",
    resolver: zodResolver(partnerRegistrationSchema),
    reValidateMode: "onChange",
    shouldUnregister: false,
  });

  const isUploading = isUploadingLogo || isUploadingLicense;
  const isNavigationDisabled = isUploading || isValidatingStep || isSubmitting;
  const currentStepIndex = partnerRegistrationSteps.findIndex(
    (step) => step.id === currentStep,
  );
  const previousStep = partnerRegistrationSteps[currentStepIndex - 1];
  const nextStep = partnerRegistrationSteps[currentStepIndex + 1];
  const canContinue = currentStep !== "confirmation";

  useEffect(() => {
    if (pendingFocus.current) {
      form.setFocus(pendingFocus.current);
      pendingFocus.current = null;
    }
  }, [currentStep, form]);

  useEffect(() => {
    if (currentUserData?.email && !form.getValues("contactEmail")) {
      form.setValue("contactEmail", currentUserData.email, { shouldValidate: true });
    }
    if (currentUserData?.phone && !form.getValues("contactPhone")) {
      form.setValue("contactPhone", currentUserData.phone, { shouldValidate: true });
    }
    if (currentUserData?.province && !form.getValues("province")) {
      form.setValue("province", currentUserData.province, { shouldValidate: true });
    }
    if (currentUserData?.address && !form.getValues("address")) {
      form.setValue("address", currentUserData.address, { shouldValidate: true });
    }
    if (currentUserData?.fullName && !form.getValues("legalRepresentativeName")) {
      form.setValue("legalRepresentativeName", currentUserData.fullName, { shouldValidate: true });
    }
    if (currentUserData?.citizenId && !form.getValues("legalRepresentativeCitizenId")) {
      form.setValue("legalRepresentativeCitizenId", currentUserData.citizenId, { shouldValidate: true });
    }
  }, [currentUserData, form]);

  useEffect(() => {
    if (!form.getValues("legalRepresentativeCitizenId")) {
      void getCurrentUserCitizenId()
        .then((citizenId) => {
          if (citizenId && !form.getValues("legalRepresentativeCitizenId")) {
            form.setValue("legalRepresentativeCitizenId", citizenId, {
              shouldValidate: true,
            });
          }
        })
        .catch(() => {});
    }

    if (!form.getValues("address") || !form.getValues("province")) {
      void getRenterAddresses()
        .then((addresses) => {
          if (Array.isArray(addresses) && addresses.length > 0) {
            const def = addresses.find((a) => a.isDefault) ?? addresses[0];
            if (def) {
              if (def.province && !form.getValues("province")) {
                form.setValue("province", def.province, { shouldValidate: true });
              }
              if (def.addressDetail && !form.getValues("address")) {
                form.setValue("address", def.addressDetail, { shouldValidate: true });
              }
              if (def.recipientPhone && !form.getValues("contactPhone")) {
                form.setValue("contactPhone", def.recipientPhone, { shouldValidate: true });
              }
            }
          }
        })
        .catch(() => {});
    }
  }, [form]);

  async function validatePreviousSteps(stepCount: number) {
    const completed: PartnerStepId[] = [];

    for (const step of partnerRegistrationSteps.slice(0, stepCount)) {
      const fields =
        step.id === "business"
          ? BUSINESS_INFORMATION_FIELDS
          : step.id === "legal"
            ? LEGAL_INFORMATION_FIELDS
            : step.id === "contact"
              ? CONTACT_INFORMATION_FIELDS
              : null;

      if (!fields) continue;

      const isValid = await form.trigger([...fields]);

      if (!isValid) {
        setCompletedStepIds((ids) => [
          ...new Set([...ids.filter((id) => id !== step.id), ...completed]),
        ]);
        const firstInvalidField = fields.find(
          (field) => form.getFieldState(field).error,
        );

        if (step.id === currentStep && firstInvalidField) {
          form.setFocus(firstInvalidField);
        } else if (step.id !== currentStep) {
          pendingFocus.current = firstInvalidField ?? null;
          setCurrentStep(step.id);
        }

        return false;
      }

      completed.push(step.id);
    }

    setCompletedStepIds((ids) => [...new Set([...ids, ...completed])]);
    return true;
  }

  async function handleStepChange(stepId: string) {
    const nextStep = partnerRegistrationSteps.find(
      (step) => step.id === stepId,
    );

    if (
      !nextStep ||
      isUploading ||
      isChangingStep.current ||
      submissionInProgress.current ||
      stepId === currentStep
    ) {
      return;
    }

    isChangingStep.current = true;
    setIsValidatingStep(true);

    try {
      const nextStepIndex = partnerRegistrationSteps.indexOf(nextStep);

      if (nextStepIndex > currentStepIndex) {
        if (!(await validatePreviousSteps(nextStepIndex))) {
          return;
        }
      }

      if (currentStep === "confirmation") {
        setHasConfirmedInformation(false);
      }
      setCurrentStep(nextStep.id);
    } finally {
      isChangingStep.current = false;
      setIsValidatingStep(false);
    }
  }

  async function handleSaveDraft() {
    const name = form.getValues("name")?.trim();
    if (!name) {
      form.setError("name", {
        message: t("partner.registration.draftNameRequired"),
      });
      form.setFocus("name");
      return;
    }

    setIsSubmitting(true);
    try {
      const draftResult = await saveOrganizationDraft(form.getValues());
      toast.success(t("partner.registration.draftSaveSuccess"));
      if (draftResult.missingRequirements) {
        setSubmittedMissingRequirements(draftResult.missingRequirements);
      }
      onSubmitted({
        id: draftResult.id,
        status: draftResult.status,
        createdAtUtc: draftResult.createdAtUtc,
        submittedAtUtc: draftResult.submittedAtUtc,
        missingRequirements: draftResult.missingRequirements,
      });
    } catch (error) {
      const errorMessage = applyPartnerApiErrors(
        error,
        form,
        setCurrentStep,
        setSubmittedMissingRequirements,
        t("partner.registration.genericError"),
      );
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRegistrationSubmit() {
    if (
      currentStep !== "confirmation" ||
      !hasConfirmedInformation ||
      isNavigationDisabled ||
      submissionInProgress.current ||
      hasSubmitted.current
    ) {
      return;
    }

    submissionInProgress.current = true;
    setIsSubmitting(true);
    try {
      if (!(await validatePreviousSteps(partnerRegistrationSteps.length - 1))) {
        setHasConfirmedInformation(false);
        return;
      }

      if (initialOrganization) {
        if (initialOrganization.status === ORGANIZATION_STATUS.draft) {
          await saveOrganizationDraft(form.getValues());
          const submitted = await submitOrganizationDraft(initialOrganization.id);
          hasSubmitted.current = true;
          onSubmitted(submitted);
        } else {
          const updated = await updateOrganizationProfile(initialOrganization.id, form.getValues());
          hasSubmitted.current = true;
          onSubmitted(updated);
        }
      } else {
        const registration = await registerOrganization(form.getValues());
        if (!registration?.organizationId || !Number.isInteger(registration.status)) {
          throw new Error("Missing registration response.");
        }
        hasSubmitted.current = true;
        // Render from the POST response immediately; no additional GET after creation.
        onSubmitted({
          id: registration.organizationId,
          status: registration.status,
          createdAtUtc: registration.createdAtUtc,
          submittedAtUtc: registration.submittedAtUtc,
        });
      }
    } catch (error) {
      const errorMessage = applyPartnerApiErrors(
        error,
        form,
        setCurrentStep,
        setSubmittedMissingRequirements,
        t("partner.registration.genericError"),
      );
      toast.error(errorMessage);
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();

          if (canContinue && nextStep) {
            void handleStepChange(nextStep.id);
          } else if (currentStep === "confirmation") {
            void handleRegistrationSubmit();
          }
        }}
      >
        <MultiStepFormLayout
          completedStepIds={completedStepIds}
          currentStep={currentStep}
          footer={
            <div
              className={
                currentStep === "confirmation"
                  ? "flex w-full flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between"
                  : previousStep
                    ? "flex w-full items-center justify-between gap-3"
                    : "flex items-center justify-self-end-safe gap-3"
              }
            >
              {previousStep && (
                <>
                  <Button
                    disabled={isNavigationDisabled}
                    onClick={() => {
                      if (previousStep) {
                        void handleStepChange(previousStep.id);
                      }
                    }}
                    type="button"
                    variant="secondary"
                  >
                    <ArrowLeft className="size-4" />{" "}
                    {t("partner.registration.actions.back")}
                  </Button>
                </>
              )}
              {!previousStep && onCancel && (
                <Button
                  disabled={isNavigationDisabled}
                  onClick={onCancel}
                  type="button"
                  variant="secondary"
                >
                  {t("partner.registration.actions.cancelEdit")}
                </Button>
              )}
              <Button
                disabled={isNavigationDisabled || isSubmitting}
                onClick={() => {
                  void handleSaveDraft();
                }}
                type="button"
                variant="secondary"
              >
                {t("partner.registration.actions.saveDraft")}
              </Button>
              {canContinue && nextStep ? (
                <Button
                  disabled={isNavigationDisabled}
                  onClick={() => {
                    void handleStepChange(nextStep.id);
                  }}
                  type="button"
                >
                  {t("partner.registration.actions.continue")}{" "}
                  <ArrowRight className="size-4" />
                </Button>
              ) : null}
              {currentStep === "confirmation" ? (
                <Button
                  disabled={isNavigationDisabled || !hasConfirmedInformation}
                  onClick={() => {
                    void handleRegistrationSubmit();
                  }}
                  type="button"
                >
                  {isSubmitting ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                  {isSubmitting
                    ? t("partner.registration.actions.submitting")
                    : t("partner.registration.actions.submit")}
                </Button>
              ) : null}
            </div>
          }
          isStepNavigationDisabled={isNavigationDisabled}
          onStepChange={(stepId) => {
            void handleStepChange(stepId);
          }}
          steps={partnerRegistrationSteps}
          variant={currentStep === "confirmation" ? "plain" : "card"}
        >
          {missingRequirements.length > 0 && (
            <div className="mb-6 rounded-lg border border-warning/30 bg-warning/10 p-4 text-left text-sm">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <CircleAlert className="size-4 shrink-0 text-warning" />
                <span>{t("partner.registration.missingRequirementsTitle")}</span>
              </div>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs sm:text-sm text-foreground">
                {missingRequirements.map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </div>
          )}
          {currentStep === "business" ? (
            <BusinessInformationStep
              isUploadingLogo={isUploadingLogo}
              logoPreviewUrl={logoPreviewUrl}
              onLogoPreviewChange={setLogoPreviewUrl}
              onLogoUploadingChange={setIsUploadingLogo}
            />
          ) : null}
          {currentStep === "legal" ? (
            <LegalInformationStep
              licenseDocument={licenseDocument}
              onLicenseDocumentChange={setLicenseDocument}
              onLicenseUploadingChange={setIsUploadingLicense}
            />
          ) : null}
          {currentStep === "contact" ? <ContactInformationStep /> : null}
          {currentStep === "confirmation" ? (
            <ConfirmationStep
              confirmed={hasConfirmedInformation}
              disabled={isNavigationDisabled}
              licenseDocument={licenseDocument}
              logoPreviewUrl={logoPreviewUrl}
              onConfirmedChange={setHasConfirmedInformation}
              onEdit={(stepId) => {
                void handleStepChange(stepId);
              }}
            />
          ) : null}
        </MultiStepFormLayout>
      </form>
    </FormProvider>
  );
}

function applyPartnerApiErrors(
  error: unknown,
  form: UseFormReturn<PartnerRegistrationFormValues>,
  setCurrentStep: (step: PartnerStepId) => void,
  setMissingRequirements: React.Dispatch<React.SetStateAction<string[] | null>>,
  fallbackErrorMessage: string,
): string {
  if (!(error instanceof ApiError)) {
    return error instanceof Error ? error.message : fallbackErrorMessage;
  }

  let firstInvalidField: keyof PartnerRegistrationFormValues | null = null;

  // 1. Check for fieldErrors in details/responseBody
  const fieldErrors = error.fieldErrors || {};
  for (const [rawField, messages] of Object.entries(fieldErrors)) {
    const normalized = rawField.charAt(0).toLowerCase() + rawField.slice(1);
    let targetField: keyof PartnerRegistrationFormValues | null = null;

    if (normalized in form.getValues()) {
      targetField = normalized as keyof PartnerRegistrationFormValues;
    } else if (
      normalized.toLowerCase() === "organizationname" ||
      normalized.toLowerCase() === "orgname"
    ) {
      targetField = "name";
    } else if (
      normalized.toLowerCase() === "phone" ||
      normalized.toLowerCase() === "phonenumber"
    ) {
      targetField = "contactPhone";
    } else if (normalized.toLowerCase() === "email") {
      targetField = "contactEmail";
    } else if (
      normalized.toLowerCase() === "licensedocument" ||
      normalized.toLowerCase() === "businesslicense"
    ) {
      targetField = "businessLicenseDocumentMediaId";
    } else if (normalized.toLowerCase() === "citizenid") {
      targetField = "legalRepresentativeCitizenId";
    }

    if (targetField && messages.length > 0) {
      form.setError(targetField, { message: messages.join("; ") });
      if (!firstInvalidField) {
        firstInvalidField = targetField;
      }
    }
  }

  // 2. Check for missing requirements on error response body or details
  const responseBody =
    error.responseBody && typeof error.responseBody === "object"
      ? (error.responseBody as Record<string, unknown>)
      : undefined;
  const errorsObj =
    responseBody && typeof responseBody.errors === "object" && responseBody.errors !== null
      ? (responseBody.errors as Record<string, unknown>)
      : undefined;
  const errorMissing =
    Array.isArray(responseBody?.missingRequirements)
      ? (responseBody.missingRequirements as string[])
      : Array.isArray(errorsObj?.MissingRequirements)
        ? (errorsObj.MissingRequirements as string[])
        : null;

  if (errorMissing && errorMissing.length > 0) {
    setMissingRequirements(errorMissing);
  } else if (
    /(?:C\u00f2n thi\u1ebfu|Missing):/i.test(error.message) ||
    error.code === "MISSING_REQUIREMENTS"
  ) {
    const missingPart = error.message.split(/(?:C\u00f2n thi\u1ebfu|Missing):/i)[1];
    if (missingPart) {
      const parsed = missingPart
        .replace(/\.$/, "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parsed.length > 0) {
        setMissingRequirements(parsed);
      }
    }
  }

  // 3. Handle specific known error codes
  if (
    error.code === "INVALID_TAX_CODE" ||
    error.code === "ORGANIZATION_TAX_CODE_ALREADY_EXISTS"
  ) {
    form.setError("taxCode", { message: error.message });
    if (!firstInvalidField) firstInvalidField = "taxCode";
  } else if (
    error.code === "INVALID_PHONE" ||
    error.code === "INVALID_CONTACT_PHONE"
  ) {
    form.setError("contactPhone", { message: error.message });
    if (!firstInvalidField) firstInvalidField = "contactPhone";
  } else if (
    error.code === "INVALID_EMAIL" ||
    error.code === "INVALID_CONTACT_EMAIL"
  ) {
    form.setError("contactEmail", { message: error.message });
    if (!firstInvalidField) firstInvalidField = "contactEmail";
  } else if (error.code === "INVALID_LOGO") {
    form.setError("logoMediaId", { message: error.message });
    if (!firstInvalidField) firstInvalidField = "logoMediaId";
  } else if (
    error.code === "INVALID_BUSINESS_LICENSE" ||
    error.code === "DOCUMENT_INVALID"
  ) {
    form.setError("businessLicenseDocumentMediaId", { message: error.message });
    if (!firstInvalidField) firstInvalidField = "businessLicenseDocumentMediaId";
  }

  // 4. If we found an invalid field, navigate to its step and focus
  if (firstInvalidField) {
    const field = firstInvalidField;
    if ((BUSINESS_INFORMATION_FIELDS as readonly string[]).includes(field)) {
      setCurrentStep("business");
    } else if ((LEGAL_INFORMATION_FIELDS as readonly string[]).includes(field)) {
      setCurrentStep("legal");
    } else if ((CONTACT_INFORMATION_FIELDS as readonly string[]).includes(field)) {
      setCurrentStep("contact");
    }
    setTimeout(() => form.setFocus(field), 50);
  }

  return error.message;
}
