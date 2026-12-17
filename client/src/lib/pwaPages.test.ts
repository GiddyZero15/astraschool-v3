import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const raiz = path.resolve(import.meta.dirname, "../../..");
const ler = (arquivo: string) => readFileSync(path.join(raiz, arquivo), "utf8");

describe("PWA sob /astraschool-v3/", () => {
  it("manifest e HTML usam caminhos do subcaminho", () => {
    const manifest = JSON.parse(ler("client/public/manifest.webmanifest")) as {
      scope: string; start_url: string; icons: Array<{ src: string }>;
    };
    expect(manifest.scope).toBe(".");
    expect(manifest.start_url).toBe("./?source=pwa");
    expect(manifest.icons.every((icon) => icon.src.startsWith("icons/"))).toBe(true);
    expect(ler("client/index.html")).toContain("%BASE_URL%manifest.webmanifest");
    expect(ler("package.json")).toContain("VITE_BASE_PATH=/astraschool-v3/");
  });

  it("service worker só guarda interface do próprio escopo", () => {
    const sw = ler("client/public/sw.js");
    expect(sw).toContain('new URL("./", self.location.href).pathname');
    expect(sw).toContain('request.method !== "GET"');
    expect(sw).toContain("url.origin !== self.location.origin");
    expect(sw).toContain('relativo.startsWith("api/")');
    expect(sw).not.toContain("openrouter.ai/api/v1/chat");
  });

  it("página de instalação entra no Pages sem sobrescrever a casca", () => {
    const baixar = ler("client/public/baixar.html");
    const sw = ler("client/public/sw.js");
    expect(baixar).toContain("Instalar pelo Chrome");
    expect(baixar).toContain("Adicionar à Tela de Início");
    expect(baixar).toContain("https://openrouter.ai/keys");
    expect(baixar).toContain('href="./"');
    expect(sw).toContain('"./baixar.html"');
    expect(sw).toContain('relativo === "baixar.html"');
    expect(ler("scripts/prepare-pages.mjs")).toContain('"baixar.html"');
  });

  it("workflow usa Pages oficial com permissões mínimas", () => {
    const workflow = ler(".github/workflows/pages.yml");
    expect(workflow).toContain("contents: read");
    expect(workflow).toContain("pages: write");
    expect(workflow).toContain("id-token: write");
    expect(workflow).toContain("pnpm install --frozen-lockfile");
    expect(workflow).toContain("actions/configure-pages@v5");
    expect(workflow).toContain("actions/upload-pages-artifact@v4");
    expect(workflow).toContain("actions/deploy-pages@v4");
  });
});
