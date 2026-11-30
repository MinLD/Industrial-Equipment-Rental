import { getRequestConfig } from "next-intl/server";

import { getMessagesForLocale } from "./messages";
import { getServerLocale } from "./server-locale";

export default getRequestConfig(async () => {
  const locale = await getServerLocale();
  const messages = await getMessagesForLocale(locale);

  return {
    locale,
    messages,
    timeZone: "Asia/Ho_Chi_Minh",
  };
});
