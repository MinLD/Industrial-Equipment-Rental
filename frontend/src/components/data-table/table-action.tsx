"use client";

import { LoaderCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Button, type ButtonProps } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type TableActionProps = Pick<ButtonProps, "disabled" | "onClick"> & {
  danger?: boolean;
  href?: string;
  icon: LucideIcon;
  isLoading?: boolean;
  label: string;
};

export function TableAction({
  danger,
  disabled,
  href,
  icon: Icon,
  isLoading,
  label,
  onClick,
}: TableActionProps) {
  const glyph = isLoading
    ? <LoaderCircle aria-hidden="true" className="size-[18px] motion-safe:animate-spin" />
    : <Icon aria-hidden="true" className="size-[18px]" />;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-busy={isLoading || undefined}
          aria-label={label}
          asChild={Boolean(href)}
          className={danger
            ? "rounded-md text-red-700 hover:bg-red-50 hover:text-red-800 focus-visible:outline-error"
            : "rounded-md text-slate-600 hover:bg-slate-100 hover:text-foreground"}
          disabled={disabled}
          onClick={onClick}
          size="icon"
          type={href ? undefined : "button"}
          variant="ghost"
        >
          {href ? <Link href={href}>{glyph}</Link> : glyph}
        </Button>
      </TooltipTrigger>
      <TooltipContent sideOffset={6}>{label}</TooltipContent>
    </Tooltip>
  );
}
