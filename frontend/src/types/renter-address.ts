export type SaveRenterAddressRequest = {
  province: string;
  addressDetail: string;
  recipientName: string;
  recipientPhone: string;
  provinceCode?: string | null;
  wardCode?: string | null;
};

export type RenterAddress = SaveRenterAddressRequest & {
  id: string;
  isDefault: boolean;
};
