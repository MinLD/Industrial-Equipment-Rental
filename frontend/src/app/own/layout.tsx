import { InitializeWarehouse } from "@/components/own/warehouse/initialize-warehouse";
import { cookies } from "next/headers";

import { ScopedIntlProvider } from "@/components/i18n/scoped-intl-provider";
import { NotificationProvider } from "@/providers/notification-provider";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { OWN_CLIENT_NAMESPACES } from "@/i18n/messages";
import { filterDashboardNavigationByPermissions } from "@/config/admin-navigation";
import { OW_NAVIGATION } from "@/config/ow-navigation";
import { AUTH_COOKIE_NAMES } from "@/services/auth-cookie";
import { getJwtPermissions } from "@/services/auth-token";
import { getCurrentUser } from "@/services/session-service";
import {
  getInitialNotificationsForServer,
  getUnreadCountForServer,
} from "@/services/notification-server-service";

export default async function OwLayout({ children }: LayoutProps<"/own">) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(AUTH_COOKIE_NAMES[0])?.value;
  const permissions = accessToken ? getJwtPermissions(accessToken) : [];
  const navigation = filterDashboardNavigationByPermissions(
    OW_NAVIGATION,
    permissions,
  );
  const [user, initialUnreadCount, initialNotifications] = await Promise.all([
    getCurrentUser(),
    getUnreadCountForServer(),
    getInitialNotificationsForServer(),
  ]);

  return (
    <ScopedIntlProvider namespaces={OWN_CLIENT_NAMESPACES}>
      <NotificationProvider
        key={user?.id ?? "guest"}
        userId={user?.id ?? null}
        initialUnreadCount={initialUnreadCount}
        initialNotifications={initialNotifications}
      >
        <DashboardShell homeHref="/own" navigation={navigation} user={user}>
          {user && permissions.includes("inventory.asset.manage") && <InitializeWarehouse key={user.id} />}
          {children}
        </DashboardShell>
      </NotificationProvider>
    </ScopedIntlProvider>
  );
}
