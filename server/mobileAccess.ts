import { createHash, createHmac, timingSafeEqual } from "crypto";
import type { Express, NextFunction, Request, Response } from "express";
import { motivoDeRecusa } from "./localGuard";

export const MOBILE_COOKIE = "astraschool_mobile";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export interface MobileAccessConfig {
  enabled: boolean;
  host: string;
  pairingToken: string;
  secureCookie: boolean;
}

function truthy(value: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((value ?? "").trim().toLowerCase());
}

export function mobileAccessConfig(env: NodeJS.ProcessEnv = process.env): MobileAccessConfig {
  const enabled = truthy(env.ASTRASCHOOL_MOBILE_MODE);
  const pairingToken = env.ASTRASCHOOL_MOBILE_PAIRING_TOKEN?.trim() ?? "";
  if (enabled && (pairingToken.length < 32 || /troque|change|placeholder|example/i.test(pairingToken))) {
    throw new Error(
      "ASTRASCHOOL_MOBILE_MODE exige ASTRASCHOOL_MOBILE_PAIRING_TOKEN com pelo menos 32 caracteres aleatórios. O servidor não foi exposto."
    );
  }
  return {
    enabled,
    // Sem opt-in explícito, o padrão continua estritamente local.
    host: enabled ? env.ASTRASCHOOL_HOST?.trim() || "0.0.0.0" : "127.0.0.1",
    pairingToken,
    secureCookie: truthy(env.ASTRASCHOOL_MOBILE_SECURE_COOKIE),
  };
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function pairingTokenMatches(candidate: unknown, expected: string): boolean {
  return typeof candidate === "string" && timingSafeEqual(digest(candidate), digest(expected));
}

function sign(expiresAt: number, token: string): string {
  return createHmac("sha256", digest(token)).update(`astraschool-mobile-v1.${expiresAt}`).digest("base64url");
}

export function createMobileSession(token: string, now = Date.now()): { value: string; expiresAt: number } {
  const expiresAt = now + SESSION_MS;
  return { value: `v1.${expiresAt}.${sign(expiresAt, token)}`, expiresAt };
}

export function verifyMobileSession(value: string | undefined, token: string, now = Date.now()): boolean {
  if (!value || !token) return false;
  const [version, rawExpiry, signature, extra] = value.split(".");
  const expiresAt = Number(rawExpiry);
  if (version !== "v1" || extra !== undefined || !Number.isSafeInteger(expiresAt) || expiresAt <= now || !signature) return false;
  const expected = sign(expiresAt, token);
  return signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

function hostname(host: string | undefined): string {
  try { return new URL(`http://${host ?? ""}`).hostname.toLowerCase(); } catch { return ""; }
}
export function isLocalHost(host: string | undefined): boolean { return LOCAL_HOSTS.has(hostname(host)); }

function cookieValue(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function sameOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return false;
  try { return new URL(origin).host.toLowerCase() === (req.headers.host ?? "").toLowerCase(); } catch { return false; }
}

function isJson(req: Request): boolean {
  return (req.headers["content-type"] ?? "").toLowerCase().startsWith("application/json");
}
function hasBody(req: Request): boolean {
  return Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined;
}
function authenticated(req: Request, config: MobileAccessConfig): boolean {
  return config.enabled && verifyMobileSession(cookieValue(req, MOBILE_COOKIE), config.pairingToken);
}

export function mobileRequestRefusal(req: Request, config: MobileAccessConfig): string | null {
  const path = req.originalUrl.split("?")[0];
  if (path === "/api/mobile/status" && req.method === "GET") return null;
  if (path === "/api/mobile/pair" && req.method === "POST") {
    if (!config.enabled) return "mobile-disabled";
    if (!sameOrigin(req)) return "origem";
    if (!isJson(req)) return "formato";
    return null;
  }
  if (!config.enabled || isLocalHost(req.headers.host)) {
    return motivoDeRecusa({
      method: req.method,
      host: req.headers.host,
      origin: typeof req.headers.origin === "string" ? req.headers.origin : undefined,
      contentType: req.headers["content-type"],
      temCorpo: hasBody(req),
    });
  }
  if (!authenticated(req, config)) return "pareamento";
  if (req.headers["sec-fetch-site"] === "cross-site") return "origem";
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase())) {
    if (!sameOrigin(req)) return "origem";
    if (hasBody(req) && !isJson(req)) return "formato";
  }
  return null;
}

const failures = new Map<string, { count: number; resetAt: number }>();

export function registerMobileAccess(app: Express, config: MobileAccessConfig): void {
  // Guarda antes do parser JSON: pedido remoto sem pareamento nem é lido.
  app.use("/api", (req: Request, res: Response, next: NextFunction) => {
    const refusal = mobileRequestRefusal(req, config);
    if (!refusal) return next();
    res.status(refusal === "pareamento" ? 401 : 403).json({
      error: refusal === "pareamento"
        ? "Pareie este celular com o código definido no servidor do AstraSchool."
        : "Pedido recusado pela proteção de acesso do AstraSchool.",
      code: refusal,
    });
  });
}

export function registerMobileAccessRoutes(app: Express, config: MobileAccessConfig): void {
  app.get("/api/mobile/status", (req, res) => {
    const local = isLocalHost(req.headers.host);
    const auth = authenticated(req, config);
    res.setHeader("Cache-Control", "no-store");
    res.json({ mobileMode: config.enabled, authenticated: auth, pairingRequired: config.enabled && !local && !auth });
  });

  app.post("/api/mobile/pair", (req, res) => {
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const state = failures.get(key);
    if (state && state.resetAt > now && state.count >= 10) {
      res.setHeader("Retry-After", String(Math.ceil((state.resetAt - now) / 1000)));
      return res.status(429).json({ error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." });
    }
    if (!pairingTokenMatches(req.body?.code, config.pairingToken)) {
      failures.set(key, { count: state && state.resetAt > now ? state.count + 1 : 1, resetAt: state && state.resetAt > now ? state.resetAt : now + 15 * 60 * 1000 });
      return res.status(401).json({ error: "Código de pareamento incorreto." });
    }
    failures.delete(key);
    const session = createMobileSession(config.pairingToken, now);
    const secure = config.secureCookie || req.secure || req.headers["x-forwarded-proto"] === "https";
    res.setHeader("Set-Cookie", `${MOBILE_COOKIE}=${encodeURIComponent(session.value)}; Path=/api; Expires=${new Date(session.expiresAt).toUTCString()}; Max-Age=${SESSION_MS / 1000}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`);
    res.setHeader("Cache-Control", "no-store");
    return res.json({ ok: true, expiresAt: session.expiresAt });
  });

  app.post("/api/mobile/logout", (req, res) => {
    const secure = config.secureCookie || req.secure || req.headers["x-forwarded-proto"] === "https";
    res.setHeader("Set-Cookie", `${MOBILE_COOKIE}=; Path=/api; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`);
    res.json({ ok: true });
  });
}
