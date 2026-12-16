import { describe, expect, it } from "vitest";
import {
  createMobileSession,
  mobileAccessConfig,
  mobileRequestRefusal,
  pairingTokenMatches,
  verifyMobileSession,
} from "./mobileAccess";

const token = "x".repeat(48);
const config = { enabled: true, host: "0.0.0.0", pairingToken: token, secureCookie: false };
function req(overrides: Record<string, unknown> = {}) {
  return {
    method: "POST",
    originalUrl: "/api/lia",
    headers: { host: "192.168.0.10:3000", origin: "http://192.168.0.10:3000", "content-type": "application/json", "content-length": "2" },
    ...overrides,
  } as never;
}

describe("acesso mobile opt-in", () => {
  it("mantém localhost como padrão e recusa expor sem token forte", () => {
    expect(mobileAccessConfig({}).host).toBe("127.0.0.1");
    expect(() => mobileAccessConfig({ ASTRASCHOOL_MOBILE_MODE: "1" })).toThrow(/não foi exposto/);
    expect(mobileAccessConfig({ ASTRASCHOOL_MOBILE_MODE: "1", ASTRASCHOOL_MOBILE_PAIRING_TOKEN: token }).host).toBe("0.0.0.0");
  });

  it("sessão expira e rotacionar o token invalida sessões antigas", () => {
    const session = createMobileSession(token, 1_000);
    expect(verifyMobileSession(session.value, token, 2_000)).toBe(true);
    expect(verifyMobileSession(session.value, "y".repeat(48), 2_000)).toBe(false);
    expect(verifyMobileSession(session.value, token, session.expiresAt + 1)).toBe(false);
    expect(pairingTokenMatches(token, token)).toBe(true);
    expect(pairingTokenMatches("errado", token)).toBe(false);
  });

  it("API remota exige pareamento e mutação da mesma origem", () => {
    expect(mobileRequestRefusal(req(), config)).toBe("pareamento");
    const cookie = `astraschool_mobile=${createMobileSession(token).value}`;
    expect(mobileRequestRefusal(req({ headers: { host: "192.168.0.10:3000", origin: "http://192.168.0.10:3000", "content-type": "application/json", "content-length": "2", cookie } }), config)).toBeNull();
    expect(mobileRequestRefusal(req({ headers: { host: "192.168.0.10:3000", origin: "https://site-qualquer.example", "content-type": "application/json", "content-length": "2", cookie } }), config)).toBe("origem");
  });

  it("pareamento só aceita JSON da própria origem", () => {
    expect(mobileRequestRefusal(req({ originalUrl: "/api/mobile/pair" }), config)).toBeNull();
    expect(mobileRequestRefusal(req({ originalUrl: "/api/mobile/pair", headers: { host: "192.168.0.10:3000", origin: "https://site-qualquer.example", "content-type": "application/json", "content-length": "2" } }), config)).toBe("origem");
  });
});
