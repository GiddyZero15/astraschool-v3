import { BASE_DO_APP, caminhoDoApp } from "./runtimeMode";

export function isIosDevice(userAgent: string, platform = "", maxTouchPoints = 0): boolean {
  return /iPad|iPhone|iPod/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
}

export function isStandaloneDisplay(matchMedia: (query: string) => { matches: boolean }, navigatorStandalone?: boolean): boolean {
  return matchMedia("(display-mode: standalone)").matches || navigatorStandalone === true;
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator) || !window.isSecureContext) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(caminhoDoApp("sw.js"), { scope: BASE_DO_APP })
      .then((registration) => registration.update())
      .catch(() => undefined);
  });
}
