import type { ReactNode } from "react";

import { ScopedIntlProvider } from "@/components/i18n/scoped-intl-provider";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { PartnerHistoryRefresh } from "@/components/partner/partner-history-refresh";
import { PUBLIC_CLIENT_NAMESPACES } from "@/i18n/messages";
import { PublicAreaProvider } from "@/providers/public-area-provider";
import { CartProvider } from "@/providers/cart-provider";
import { PaymentHubProvider } from "@/providers/payment-hub-provider";
import { NotificationProvider } from "@/providers/notification-provider";
import { getStoredPublicArea } from "@/services/public-area-server-service";
import { getCurrentUser } from "@/services/session-service";
import { getRentalCartForServer } from "@/services/rental-cart-server-service";
import {
  getInitialNotificationsForServer,
  getUnreadCountForServer,
} from "@/services/notification-server-service";

type SiteLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default async function SiteLayout({ children }: SiteLayoutProps) {
  const [initialArea, user] = await Promise.all([getStoredPublicArea(), getCurrentUser()]);
  const [initialCart, initialUnreadCount, initialNotifications] = await Promise.all([
    user ? getRentalCartForServer() : undefined,
    user ? getUnreadCountForServer() : null,
    user ? getInitialNotificationsForServer() : null,
  ]);
  return (
    <ScopedIntlProvider namespaces={PUBLIC_CLIENT_NAMESPACES}>
      <PublicAreaProvider initialArea={initialArea}>
        <CartProvider
          key={user?.id ?? "guest"}
          initialItems={initialCart ?? undefined}
          userId={user?.id ?? null}
        >
          <PaymentHubProvider enabled={Boolean(user)}>
            <NotificationProvider
              key={user?.id ?? "guest"}
              userId={user?.id ?? null}
              initialUnreadCount={initialUnreadCount}
              initialNotifications={initialNotifications}
            >
              <div className="flex min-h-screen flex-col">
                <PartnerHistoryRefresh />
                <Header />
                <main className="flex flex-1 flex-col">{children}</main>
                <Footer />
              </div>
            </NotificationProvider>
          </PaymentHubProvider>
        </CartProvider>
      </PublicAreaProvider>
    </ScopedIntlProvider>
  );
}
