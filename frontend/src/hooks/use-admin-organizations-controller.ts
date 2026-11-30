"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";

import type { ApiResult } from "@/services/api-error";
import type { AdminOrganizationDetail, AdminOrganizationSummary } from "@/types/admin-organizations";

export function useAdminOrganizationsController(
  fetchOrganizationDetail: (
    id: string,
  ) => Promise<ApiResult<AdminOrganizationDetail>>,
) {
  const t = useTranslations("admin");
  const [selectedOrganization, setSelectedOrganization] = useState<AdminOrganizationSummary | null>(null);
  const [detailOrganization, setDetailOrganization] = useState<AdminOrganizationDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailRequestId = useRef(0);

  async function handleViewOrganization(organization: AdminOrganizationSummary) {
    const requestId = ++detailRequestId.current;
    setSelectedOrganization(organization);
    setDetailOrganization(null);
    setDetailError(null);
    setIsLoadingDetail(true);

    try {
      const detail = await fetchOrganizationDetail(organization.id);

      if (requestId === detailRequestId.current) {
        if (!detail.success) {
          setDetailError(detail.error.message);
          return;
        }
        setDetailOrganization(detail.data);
      }
    } catch (error) {
      if (requestId === detailRequestId.current) {
        setDetailError(error instanceof Error ? error.message : t("organizations.loadDetailError"));
      }
    } finally {
      if (requestId === detailRequestId.current) {
        setIsLoadingDetail(false);
      }
    }
  }

  function closeDetail() {
    ++detailRequestId.current;
    setSelectedOrganization(null);
    setDetailOrganization(null);
    setDetailError(null);
    setIsLoadingDetail(false);
  }

  function refreshDetail() {
    if (selectedOrganization) {
      void handleViewOrganization(selectedOrganization);
    }
  }

  function handleOrganizationUpdated(organization: AdminOrganizationDetail) {
    setDetailOrganization((currentOrganization) =>
      currentOrganization?.id === organization.id ? organization : currentOrganization,
    );
    setSelectedOrganization((currentOrganization) =>
      currentOrganization?.id === organization.id
        ? {
            ...currentOrganization,
            logoMediaId: organization.logoMediaId,
            logoUrl: organization.logoUrl,
            name: organization.name,
            province: organization.province,
            slug: organization.slug,
            status: organization.status,
            type: organization.type,
          }
        : currentOrganization,
    );
  }

  return {
    closeDetail,
    detailError,
    detailOrganization,
    handleOrganizationUpdated,
    handleViewOrganization,
    isLoadingDetail,
    refreshDetail,
    selectedOrganization,
  };
}
