import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";

import { pickMessages, type MessageNamespace } from "@/i18n/messages";

type ScopedIntlProviderProps = Readonly<{
  children: ReactNode;
  namespaces: readonly MessageNamespace[];
}>;

export async function ScopedIntlProvider({
  children,
  namespaces,
}: ScopedIntlProviderProps) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={pickMessages(messages as Record<string, unknown>, namespaces)}
      timeZone="Asia/Ho_Chi_Minh"
    >
      {children}
    </NextIntlClientProvider>
  );
}
