import { beforeEach, describe, expect, it, vi } from "vitest";
import { activeJobs, clearJob, getJob, isRunning, startJob, subscribe } from "./backgroundJobs";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  for (const job of activeJobs()) clearJob(job.key);
});

describe("trabalho em segundo plano", () => {
  it("continua rodando mesmo sem ninguém observando (troca de tela)", async () => {
    const gate = deferred<string>();
    const promise = startJob("k1", "Escrevendo", async () => gate.promise);

    // ninguém está inscrito — equivale a ter saído da aba
    expect(isRunning("k1")).toBe(true);
    gate.resolve("resposta completa");
    await promise;

    // a tela volta e reencontra o resultado
    expect(getJob("k1")?.status).toBe("pronto");
    expect(getJob("k1")?.text).toBe("resposta completa");
  });

  it("guarda o texto parcial para quem voltar no meio", async () => {
    const gate = deferred<string>();
    const promise = startJob("k2", "Escrevendo", async (onDelta) => {
      onDelta("pri");
      // o texto sai em lotes (~120ms) para a página não travar; depois da
      // pausa o pedaço seguinte também fica disponível
      await new Promise((resolve) => setTimeout(resolve, 140));
      onDelta("meira parte");
      await new Promise((resolve) => setTimeout(resolve, 140));
      onDelta("");
      return gate.promise;
    });

    await new Promise((resolve) => setTimeout(resolve, 320));
    expect(getJob("k2")?.status).toBe("rodando");
    expect(getJob("k2")?.text).toContain("primeira parte");

    gate.resolve("primeira parte e o resto");
    await promise;
    expect(getJob("k2")?.text).toBe("primeira parte e o resto");
  });

  it("clicar duas vezes não dispara duas chamadas à LIA", async () => {
    const run = vi.fn(async () => "uma vez só");
    const first = startJob("k3", "x", run);
    const second = startJob("k3", "x", run);
    expect(first).toBe(second);
    await first;
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("avisa quem se inscreve depois que o trabalho começou", async () => {
    const gate = deferred<string>();
    const promise = startJob("k4", "x", async () => gate.promise);

    const seen: string[] = [];
    subscribe("k4", (job) => seen.push(job.status));
    gate.resolve("ok");
    await promise;

    expect(seen).toContain("pronto");
  });

  it("registra o erro sem derrubar quem observa", async () => {
    const promise = startJob("k5", "x", async () => { throw new Error("limite atingido"); });
    await expect(promise).rejects.toThrow("limite atingido");
    expect(getJob("k5")?.status).toBe("erro");
    expect(getJob("k5")?.error).toContain("limite");
  });

  it("texto parcial não se perde quando o trabalho falha", async () => {
    // O lote de texto pendente precisa ser descarregado também no erro:
    // sem isso, o aviso parcial sumia junto com a falha e quem voltava
    // para a página lia só o erro, sem o que já tinha sido produzido.
    const promise = startJob("k10", "x", async (onDelta) => {
      onDelta("aviso parcial");
      throw new Error("falhou depois");
    });
    await expect(promise).rejects.toThrow("falhou depois");
    expect(getJob("k10")?.status).toBe("erro");
    expect(getJob("k10")?.text).toContain("aviso parcial");
  });

  it("lista o que está rodando para o aviso global", async () => {
    const gate = deferred<string>();
    const promise = startJob("k6", "Revisando seu código", async () => gate.promise);
    expect(activeJobs().map((job) => job.label)).toContain("Revisando seu código");
    gate.resolve("fim");
    await promise;
    expect(activeJobs()).toHaveLength(0);
  });

  it("texto chegando NÃO acorda os observadores globais", async () => {
    // Regressão: cada pedaço de texto avisava o app inteiro, que redesenhava
    // milhares de vezes durante uma resposta longa e travava a página.
    const globalCalls: string[] = [];
    const stop = subscribe("*", (job) => globalCalls.push(job.status));

    const gate = deferred<string>();
    const promise = startJob("k8", "Escrevendo", async (onDelta) => {
      for (let i = 0; i < 500; i++) onDelta("token ");
      return gate.promise;
    });

    await Promise.resolve();
    // apenas o "começou" — nenhum aviso pelos 500 pedaços de texto
    expect(globalCalls).toEqual(["rodando"]);

    gate.resolve("fim");
    await promise;
    expect(globalCalls).toEqual(["rodando", "pronto"]);
    stop();
  });

  it("quem observa o trabalho específico recebe o texto crescendo", async () => {
    const seen: number[] = [];
    const stop = subscribe("k9", (job) => seen.push(job.text.length));
    const promise = startJob("k9", "x", async (onDelta) => {
      onDelta("abc");
      await new Promise((resolve) => setTimeout(resolve, 140));
      onDelta("de");
      return "abcde";
    });
    await promise;
    // chegou em partes e terminou completo
    expect(seen.some((length) => length > 0 && length < 5)).toBe(true);
    expect(getJob("k9")?.text).toBe("abcde");
    stop();
  });

  it("não descarta um trabalho que ainda está rodando", async () => {
    const gate = deferred<string>();
    const promise = startJob("k7", "x", async () => gate.promise);
    clearJob("k7");
    expect(getJob("k7")).not.toBeNull();
    gate.resolve("fim");
    await promise;
  });
});
