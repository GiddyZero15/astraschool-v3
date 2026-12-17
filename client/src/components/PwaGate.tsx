import React, { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { isIosDevice, isStandaloneDisplay } from "@/lib/pwa";
import { MODO_INDEPENDENTE } from "@/lib/runtimeMode";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type GateState = "checking" | "ready" | "pairing";

export default function PwaGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>(MODO_INDEPENDENTE ? "ready" : "checking");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstall, setShowInstall] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    if (MODO_INDEPENDENTE) return; // Pages: sem PC, sem pareamento, sem /api.
    let cancelled = false;
    fetch("/api/mobile/status", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("status");
        const data = await response.json() as { pairingRequired?: boolean };
        if (!cancelled) setState(data.pairingRequired ? "pairing" : "ready");
      })
      .catch(() => { if (!cancelled) setState("ready"); }); // offline: interface local continua utilizável
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const standalone = isStandaloneDisplay(window.matchMedia?.bind(window) ?? (() => ({ matches: false })), (navigator as Navigator & { standalone?: boolean }).standalone);
    const dismissedAt = Number(localStorage.getItem("astraschool.pwa.install.dismissedAt") ?? 0);
    const recentlyDismissed = Date.now() - dismissedAt < 14 * 24 * 60 * 60 * 1000;
    if (!standalone && !recentlyDismissed && isIosDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)) {
      setShowInstall(true);
    }
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
      if (!standalone && !recentlyDismissed) setShowInstall(true);
    };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  async function pair(event: FormEvent) {
    event.preventDefault();
    if (MODO_INDEPENDENTE) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/mobile/pair", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Não foi possível parear este celular.");
      setCode("");
      setState("ready");
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível parear este celular.");
    } finally {
      setBusy(false);
    }
  }

  function dismissInstall() {
    localStorage.setItem("astraschool.pwa.install.dismissedAt", String(Date.now()));
    setShowInstall(false);
  }

  async function install() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setShowInstall(false);
    setInstallPrompt(null);
  }

  if (state === "checking") {
    return <main className="pwa-gate"><div className="pwa-card"><h1>AstraSchool</h1><p>Preparando seu espaço de estudos…</p></div></main>;
  }

  if (state === "pairing") {
    return (
      <main className="pwa-gate">
        <form className="pwa-card" onSubmit={pair}>
          <span className="pwa-eyebrow">ACESSO MOBILE</span>
          <h1>Parear este celular</h1>
          <p>Digite o código definido em <code>ASTRASCHOOL_MOBILE_PAIRING_TOKEN</code> no PC. Ele não fica salvo no aplicativo; o servidor cria uma sessão protegida neste aparelho.</p>
          <label htmlFor="pwa-pair-code">Código de pareamento</label>
          <input id="pwa-pair-code" value={code} onChange={(event) => setCode(event.target.value)} autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} required />
          {error && <p className="pwa-error" role="alert">{error}</p>}
          <button type="submit" disabled={busy || !code.trim()}>{busy ? "Pareando…" : "Parear e entrar"}</button>
        </form>
      </main>
    );
  }

  return (
    <>
      {children}
      {!online && <div className="pwa-offline" role="status">{MODO_INDEPENDENTE ? "Offline: a interface e os dados deste aparelho continuam disponíveis; LIA, mercado e leitura de links voltam com a internet." : "Offline: a interface e os dados já neste aparelho continuam disponíveis; LIA e sincronização voltam quando o servidor estiver acessível."}</div>}
      {showInstall && (
        <aside className="pwa-install" aria-label="Instalar AstraSchool">
          <div>
            <strong>Instalar o AstraSchool</strong>
            <p>{installPrompt ? "Abra como aplicativo, em tela cheia, a partir da tela inicial." : "No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”. No Android: menu do navegador → Instalar app/Adicionar à tela inicial."}</p>
          </div>
          {installPrompt && <button type="button" onClick={() => void install()}>Instalar</button>}
          <button type="button" className="pwa-dismiss" onClick={dismissInstall} aria-label="Fechar orientação de instalação">×</button>
        </aside>
      )}
    </>
  );
}
