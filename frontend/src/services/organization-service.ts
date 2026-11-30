import { API_ENDPOINTS } from "@/config/api-endpoints";
import {
  partnerRegistrationSchema,
  type PartnerRegistrationFormValues,
} from "@/lib/validations/partner-registration";
import { organizationResponseSchema } from "@/lib/validations/organization";
import { authApiClient, authApiClientJson } from "@/services/api-client";
import { ApiError } from "@/services/api-error";
import type {
  OrganizationRegisteredResponse,
  OrganizationRegistrationRequest,
  OrganizationResponse,
} from "@/types/organization";

function nullIfBlank(value: string) {
  return value.trim() || null;
}

export async function getMyOrganization(
  signal?: AbortSignal,
): Promise<OrganizationResponse | null> {
  try {
    const response = await authApiClient(API_ENDPOINTS.backend.organizations.mine, {
      cache: "no-store",
      signal,
    });
    if (response.status === 204 || response.status === 404) return null;
    if (response.status !== 200) throw new Error("Unexpected organization response.");
    return organizationResponseSchema.parse(await response.json());
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function getOrganization(id: string): Promise<OrganizationResponse> {
  const data = await authApiClientJson<unknown>(API_ENDPOINTS.backend.organizations.detail(id), {
    cache: "no-store",
  });
  return organizationResponseSchema.parse(data);
}

export async function updateOrganizationProfile(
  id: string,
  values: PartnerRegistrationFormValues,
) {
  const payload = buildOrganizationRegistrationRequest(values);
  const { type: organizationType, ...profile } = payload;
  void organizationType;
  const data = await authApiClientJson<unknown>(API_ENDPOINTS.backend.organizations.profile(id), {
    json: profile,
    method: "PUT",
  });
  return organizationResponseSchema.parse(data);
}

export function buildOrganizationRegistrationRequest(
  values: PartnerRegistrationFormValues,
): OrganizationRegistrationRequest {
  const data = partnerRegistrationSchema.parse(values);
  return {
    name: data.name,
    type: 1,
    taxCode: data.taxCode,
    legalRepresentativeName: data.legalRepresentativeName,
    contactEmail: data.contactEmail,
    contactPhone: data.contactPhone,
    address: data.address,
    province: data.province,
    ward: data.ward,
    businessLicenseDocumentMediaId: data.businessLicenseDocumentMediaId,
    businessLicenseNumber: nullIfBlank(data.businessLicenseNumber),
    businessLicenseIssuedDate: nullIfBlank(data.businessLicenseIssuedDate),
    businessLicenseIssuedPlace: nullIfBlank(data.businessLicenseIssuedPlace),
    establishedDate: nullIfBlank(data.establishedDate),
    legalRepresentativeCitizenId: nullIfBlank(data.legalRepresentativeCitizenId),
    website: nullIfBlank(data.website),
    logoMediaId: nullIfBlank(data.logoMediaId),
    description: nullIfBlank(data.description),
  };
}

export function registerOrganization(values: PartnerRegistrationFormValues) {
  return authApiClientJson<OrganizationRegisteredResponse>(
    API_ENDPOINTS.backend.organizations.register,
    { json: buildOrganizationRegistrationRequest(values), method: "POST" },
  );
}

export async function saveOrganizationDraft(
  values: Partial<PartnerRegistrationFormValues> & { name: string },
): Promise<OrganizationResponse> {
  const payload = {
    name: values.name.trim(),
    type: 1,
    taxCode: values.taxCode?.trim() || null,
    legalRepresentativeName: values.legalRepresentativeName?.trim() || null,
    contactEmail: values.contactEmail?.trim() || null,
    contactPhone: values.contactPhone?.trim() || null,
    address: values.address?.trim() || null,
    province: values.province?.trim() || null,
    ward: values.ward?.trim() || null,
    businessLicenseDocumentMediaId: values.businessLicenseDocumentMediaId || null,
    businessLicenseNumber: values.businessLicenseNumber?.trim() || null,
    businessLicenseIssuedDate: values.businessLicenseIssuedDate || null,
    businessLicenseIssuedPlace: values.businessLicenseIssuedPlace?.trim() || null,
    establishedDate: values.establishedDate || null,
    legalRepresentativeCitizenId: values.legalRepresentativeCitizenId?.trim() || null,
    website: values.website?.trim() || null,
    logoMediaId: values.logoMediaId || null,
    description: values.description?.trim() || null,
  };
  const data = await authApiClientJson<unknown>(API_ENDPOINTS.backend.organizations.draft, {
    json: payload,
    method: "POST",
  });
  return organizationResponseSchema.parse(data);
}

export async function submitOrganizationDraft(id: string): Promise<OrganizationResponse> {
  const data = await authApiClientJson<unknown>(API_ENDPOINTS.backend.organizations.submit(id), {
    method: "POST",
  });
  return organizationResponseSchema.parse(data);
}
