import { describe, expect, it } from "vitest";
import { motivoDeRecusa } from "./localGuard";

const daTela = { method: "POST", host: "127.0.0.1:3020", origin: "http://127.0.0.1:3020", contentType: "application/json", temCorpo: true };

describe("guarda da API local", () => {
  it("deixa passar a própria tela", () => {
    expect(motivoDeRecusa(daTela)).toBeNull();
    expect(motivoDeRecusa({ ...daTela, host: "localhost:3020", origin: "http://localhost:3020" })).toBeNull();
    expect(motivoDeRecusa({ ...daTela, contentType: "application/json; charset=utf-8" })).toBeNull();
  });

  it("recusa formulário de outro site — era o caminho para gravar e rodar código na máquina", () => {
    expect(motivoDeRecusa({ ...daTela, origin: "https://site-qualquer.com", contentType: "application/x-www-form-urlencoded" })).toBe("origem");
  });

  it("recusa formulário mesmo quando o navegador não manda a origem", () => {
    expect(motivoDeRecusa({ ...daTela, origin: undefined, contentType: "application/x-www-form-urlencoded" })).toBe("formato");
    expect(motivoDeRecusa({ ...daTela, origin: undefined, contentType: "text/plain" })).toBe("formato");
  });

  it("recusa domínio de fora apontado para 127.0.0.1 (DNS rebinding)", () => {
    expect(motivoDeRecusa({ ...daTela, method: "GET", host: "atacante.com:3020", origin: undefined })).toBe("host");
  });

  it("recusa outro app local, em outra porta", () => {
    expect(motivoDeRecusa({ ...daTela, origin: "http://127.0.0.1:5173" })).toBe("origem");
  });

  it("recusa origem opaca", () => {
    expect(motivoDeRecusa({ ...daTela, origin: "null" })).toBe("origem");
  });

  it("leitura simples da própria máquina continua livre", () => {
    expect(motivoDeRecusa({ method: "GET", host: "127.0.0.1:3020", temCorpo: false })).toBeNull();
  });
});
