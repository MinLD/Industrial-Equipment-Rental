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
import { getOwnWarehouseForServer } from "@/services/queries/warehouse-queries";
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
  const [user, initialUnreadCount, initialNotifications, initialWarehouse] = await Promise.all([
    getCurrentUser(),
    getUnreadCountForServer(),
    getInitialNotificationsForServer(),
    permissions.includes("inventory.asset.manage") ? getOwnWarehouseForServer() : Promise.resolve(null),
  ]);

  return (
    <ScopedIntlProvider namespaces={OWN_CLIENT_NAMESPACES}>
      <NotificationProvider
        key={user?.id ?? "guest"}
        userId={user?.id ?? null}
        initialUnreadCount={initialUnreadCount}
        initialNotifications={initialNotifications}
        pollWhenDisconnected={false}
      >
        <DashboardShell homeHref="/own" navigation={navigation} user={user}>
          {user && initialWarehouse && <InitializeWarehouse initialResult={initialWarehouse} key={user.id} />}
          {children}
        </DashboardShell>
      </NotificationProvider>
    </ScopedIntlProvider>
  );
}
