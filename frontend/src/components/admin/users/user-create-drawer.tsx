"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SelectHTMLAttributes } from "react";
import { forwardRef, useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { ApiResult } from "@/services/api-error";

import { FormDrawer } from "@/components/forms/form-drawer";
import { PasswordField } from "@/components/forms/password-field";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import {
  createAdminUserSchema,
  type CreateAdminUserFormValues,
} from "@/lib/validations/admin-users";
import type {
  AdminRoleOption,
  CreateAdminUserRequest,
} from "@/types/admin-users";
import { isOwnerRole } from "@/utils/auth-user";
import { cn } from "@/utils/cn";
const CREATE_USER_FORM_ID = "admin-create-user-form";

type UserCreateDrawerProps = {
  fetchRoles: () => Promise<ApiResult<AdminRoleOption[]>>;
  isSubmitting?: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (request: CreateAdminUserRequest) => Promise<boolean>;
  open: boolean;
};

export function UserCreateDrawer({
  fetchRoles,
  isSubmitting = false,
  onOpenChange,
  onSubmit,
  open,
}: UserCreateDrawerProps) {
  const t = useTranslations("admin");

  return (
    <FormDrawer
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
            type="button"
            variant="secondary"
          >
            {t("common.cancel")}
          </Button>
          <Button
            disabled={isSubmitting}
            form={CREATE_USER_FORM_ID}
            type="submit"
          >
            {isSubmitting ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            {isSubmitting ? t("common.creating") : t("users.createDrawer.submit")}
          </Button>
        </div>
      }
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
      open={open}
      title={t("users.createDrawer.title")}
    >
      <CreateUserForm
        fetchRoles={fetchRoles}
        isSubmitting={isSubmitting}
        onSubmit={onSubmit}
        open={open}
      />
    </FormDrawer>
  );
}

function CreateUserForm({
  fetchRoles,
  isSubmitting,
  onSubmit,
  open,
}: {
  fetchRoles: () => Promise<ApiResult<AdminRoleOption[]>>;
  isSubmitting: boolean;
  onSubmit: (request: CreateAdminUserRequest) => Promise<boolean>;
  open: boolean;
}) {
  const t = useTranslations("admin");
  const [roles, setRoles] = useState<AdminRoleOption[]>([]);
  const [isLoadingRoles, setIsLoadingRoles] = useState(false);
  const roleOptions = useMemo(
    () => [
      ...roles
        .filter((role) => isUuid(role.id) && !isOwnerRole(role.name))
        .map((role) => ({
          label: role.name ?? role.id,
          value: role.id,
        })),
    ],
    [roles],
  );
  const {
    control,
    formState: { errors },
    getValues,
    handleSubmit,
    register,
    reset,
    setError,
    setValue,
  } = useForm<CreateAdminUserFormValues>({
    defaultValues: {
      email: "",
      fullName: "",
      password: "",
      roleId: "",
    },
    resolver: zodResolver(createAdminUserSchema),
  });

  useEffect(() => {
    if (!open) {
      return;
    }

    let isMounted = true;

    async function loadRoles() {
      setIsLoadingRoles(true);

      try {
        const nextRoles = await fetchRoles();

        if (isMounted) {
          if (!nextRoles.success) {
            toast.error(nextRoles.error.message);
            return;
          }
          setRoles(nextRoles.data);
          const availableRoles = nextRoles.data.filter(
            (role) => isUuid(role.id) && !isOwnerRole(role.name),
          );
          if (!availableRoles.some((role) => role.id === getValues("roleId"))) {
            const defaultRole = availableRoles.find((role) =>
              ["admin", "adm", "administrator"].includes(role.name?.trim().toLowerCase() ?? ""),
            );
            setValue("roleId", defaultRole?.id ?? "", { shouldValidate: Boolean(defaultRole) });
          }
        }
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t("users.createDrawer.loadRolesError"),
        );
      } finally {
        if (isMounted) {
          setIsLoadingRoles(false);
        }
      }
    }

    void loadRoles();

    return () => {
      isMounted = false;
    };
  }, [fetchRoles, getValues, open, setValue, t]);

  async function submitForm(values: CreateAdminUserFormValues) {
    if (!roleOptions.some((role) => role.value === values.roleId)) {
      setError("roleId", {
        message: t("users.createDrawer.invalidRoleError"),
      });
      return;
    }
    const request: CreateAdminUserRequest = {
      email: values.email.trim(),
      fullName: values.fullName.trim(),
      password: values.password,
      roleIds: [values.roleId],
    };

    if (await onSubmit(request)) reset();
  }

  return (
    <form
      className="grid gap-4"
      id={CREATE_USER_FORM_ID}
      noValidate
      onSubmit={handleSubmit(submitForm)}
    >
      <TextField
        disabled={isSubmitting}
        error={errors.fullName?.message}
        id="admin-create-user-name"
        label={t("users.createDrawer.fullNameLabel")}
        {...register("fullName")}
      />
      <TextField
        disabled={isSubmitting}
        error={errors.email?.message}
        id="admin-create-user-email"
        label={t("users.createDrawer.emailLabel")}
        type="email"
        {...register("email")}
      />
      <PasswordField
        disabled={isSubmitting}
        error={errors.password?.message}
        id="admin-create-user-password"
        label={t("users.createDrawer.passwordLabel")}
        {...register("password")}
      />
      <Controller
        control={control}
        name="roleId"
        render={({ field }) => (
          <SelectField
            {...field}
            disabled={isSubmitting || isLoadingRoles}
            error={errors.roleId?.message}
            label={t("users.createDrawer.roleLabel")}
            options={roleOptions}
            placeholder={
              isLoadingRoles
                ? t("users.createDrawer.loadingRoles")
                : t("users.createDrawer.selectRole")
            }
          />
        )}
      />
    </form>
  );
}

function isUuid(value?: string | null): value is string {
  return Boolean(
    value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    ),
  );
}

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  error?: string;
  label: string;
  placeholder: string;
  options: Array<{
    label: string;
    value: string;
  }>;
};

const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField({
  disabled,
  error,
  label,
  options,
  placeholder,
  ...props
}, ref) {
  return (
    <label className="space-y-1.5">
      <span className="block text-xs font-semibold uppercase text-foreground">
        {label}
      </span>
      <select
        aria-invalid={error ? true : undefined}
        className={cn(
          "flex h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-base font-semibold text-foreground outline-none transition-colors focus:border-primary disabled:cursor-not-allowed disabled:opacity-60 md:text-sm",
          error && "border-error",
        )}
        disabled={disabled}
        ref={ref}
        {...props}
      >
        <option disabled value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? <p className="text-xs font-medium text-error">{error}</p> : null}
    </label>
  );
});
