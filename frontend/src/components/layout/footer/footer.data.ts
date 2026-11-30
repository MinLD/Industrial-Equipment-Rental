type FooterLink = {
  labelKey:
    | "rentalGuide"
    | "rentalPolicy"
    | "paymentPolicy"
    | "cancellationPolicy"
    | "complaintPolicy"
    | "becomeSupplier"
    | "terms"
    | "privacy";
  label: string;
  href: string;
  available?: boolean;
};

export const FOOTER_SUPPORT_LINKS: readonly FooterLink[] = [
  {
    labelKey: "rentalGuide",
    label: "Hướng dẫn thuê thiết bị",
    href: "/rental-guide",
    available: true,
  },
  {
    labelKey: "rentalPolicy",
    label: "Chính sách thuê thiết bị",
    href: "/rental-policy",
    available: true,
  },
  {
    labelKey: "paymentPolicy",
    label: "Chính sách thanh toán",
    href: "/payment-policy",
    available: true,
  },
  {
    labelKey: "cancellationPolicy",
    label: "Hủy đơn & hoàn tiền",
    href: "/cancellation-policy",
    available: true,
  },
  {
    labelKey: "complaintPolicy",
    label: "Giải quyết khiếu nại",
    href: "/complaint-policy",
    available: true,
  },
] as const;

export const FOOTER_PARTNER_LINKS: readonly FooterLink[] = [
  {
    labelKey: "becomeSupplier",
    label: "Trở thành nhà cung cấp thiết bị",
    href: "/partner",
  },
] as const;

export const FOOTER_LEGAL_LINKS: readonly FooterLink[] = [
  {
    labelKey: "terms",
    label: "Điều khoản sử dụng",
    href: "/terms",
    available: true,
  },
  {
    labelKey: "privacy",
    label: "Chính sách bảo mật",
    href: "/privacy",
    available: true,
  },
] as const;
