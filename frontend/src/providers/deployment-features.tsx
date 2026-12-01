"use client";

import { createContext, useContext, type ReactNode } from "react";

const GoogleLoginContext = createContext(true);

export function DeploymentFeatures({ googleLogin, children }: { googleLogin: boolean; children: ReactNode }) {
  return <GoogleLoginContext value={googleLogin}>{children}</GoogleLoginContext>;
}

export function useGoogleLoginEnabled() {
  return useContext(GoogleLoginContext);
}
