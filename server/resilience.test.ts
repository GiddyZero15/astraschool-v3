import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { describeFailure, guardAgainstCrashes } from "./resilience";

describe("rede de segurança do servidor", () => {
  it("uma promessa rejeitada sem dono não derruba mais o app", () => {
    const emitter = new EventEmitter();
    const logger = { warn: vi.fn() };
    guardAgainstCrashes(emitter, logger);

    // Sem um ouvinte para 'unhandledRejection' o Node encerra o processo, e o
    // aluno perde a sessão de estudo inteira.
    expect(emitter.listenerCount("unhandledRejection")).toBe(1);
    emitter.emit("unhandledRejection", new Error("This operation was aborted"));
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("This operation was aborted"));
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("continua no ar"));
  });

  it("também segura exceção não tratada", () => {
    const emitter = new EventEmitter();
    const logger = { warn: vi.fn() };
    guardAgainstCrashes(emitter, logger);
    emitter.emit("uncaughtException", new Error("falha qualquer"));
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("falha qualquer"));
  });

  it("descreve a falha mesmo quando não é um Error", () => {
    expect(describeFailure(new Error("com mensagem"))).toBe("com mensagem");
    expect(describeFailure("texto solto")).toBe("texto solto");
    expect(describeFailure(undefined)).toBe("undefined");
  });
});
