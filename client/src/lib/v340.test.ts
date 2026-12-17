// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { TEMAS, ehTema, escolherTema, temaAtual, usaCamadaNova } from "./temas";
import { AREAS_DE_ESTUDO, ORDEM_DAS_AREAS, areaDoCurso, ehArea } from "./areas";
import { lerConsolidacao } from "./cerebroLia";
import {
  cerebroVazio,
  contextoDoCerebro,
  definirPerfil,
  lerCerebro,
  lerPerfil,
  registrarAula,
} from "./cerebro";
import {
  concluirGuia,
  deveLembrarBackup,
  deveMostrarGuia,
  dispensarLembreteDeBackup,
  registrarBackup,
} from "./boasVindas";
import { contextoCompletoDoCerebro, motorMaisForte } from "./modoCriador";
import { CRIADOR, NOVIDADES_DA_VERSAO, VERSAO_ATUAL } from "./versao";

beforeEach(() => localStorage.clear());

describe("temas da v3.4", () => {
  it("são seis, com original padrão e camada nova nos demais", () => {
    expect(TEMAS.map((t) => t.id)).toEqual(["original", "meta", "material", "fluent", "criador", "terminal"]);
    expect(temaAtual()).toBe("original");
    expect(usaCamadaNova("original")).toBe(false);
    for (const tema of TEMAS.slice(1)) expect(usaCamadaNova(tema.id)).toBe(true);
    // Rótulo descritivo "inspirado em", sem prometer marca oficial.
    expect(TEMAS.find((t) => t.id === "material")?.nome).toMatch(/inspirado em/i);
    expect(TEMAS.find((t) => t.id === "criador")?.descricao).toMatch(/listras azuis/i);
  });

  it("escolha salva no aparelho e valor estranho cai no original", () => {
    escolherTema("terminal");
    expect(temaAtual()).toBe("terminal");
    expect(document.documentElement.dataset.tema).toBe("terminal");
    expect(ehTema("google")).toBe(false);
    localStorage.setItem("astra-tema-v1", "inventado");
    expect(temaAtual()).toBe("original");
  });
});

describe("áreas novas da v3.4", () => {
  it("nove áreas separadas, todas completas", () => {
    expect(ORDEM_DAS_AREAS).toHaveLength(9);
    for (const id of ORDEM_DAS_AREAS) {
      const area = AREAS_DE_ESTUDO[id];
      expect(area.nome.length).toBeGreaterThan(2);
      expect(area.trilhas.length).toBeGreaterThanOrEqual(7);
      expect(area.regras.length).toBeGreaterThanOrEqual(3);
      expect(ehArea(id)).toBe(true);
      expect(areaDoCurso({ area: id })).toBe(id);
    }
    // Curso antigo sem área continua caindo onde caía.
    expect(areaDoCurso({})).toBe("engenharia");
  });

  it("regras honestas: marketing, economia e finanças sem promessa de ganho", () => {
    const texto = (id: keyof typeof AREAS_DE_ESTUDO) =>
      [...AREAS_DE_ESTUDO[id].regras, AREAS_DE_ESTUDO[id].persona].join(" ");
    expect(texto("marketing")).toMatch(/nunca garanta/i);
    expect(texto("marketing")).toMatch(/antiplágio|direitos autorais/i);
    expect(texto("gerais")).toMatch(/fato de opinião/i);
    expect(texto("economia")).toMatch(/não recomendação/i);
    expect(texto("financas")).toMatch(/não recomendação/i);
    expect(texto("financas")).toMatch(/nunca.*prometa ganho/i);
  });

  it("consolidação do cérebro reconhece as áreas novas", () => {
    const lido = lerConsolidacao({
      mudancas: [
        { acao: "criar", tipo: "lacuna", texto: "Confunde margem com lucro", area: "administracao" },
        { acao: "criar", tipo: "forca", texto: "Vocabulário de inglês crescendo", area: "linguagens" },
        { acao: "criar", tipo: "erro", texto: "Algo inventado", area: "planeta" },
      ],
      ligacoes: [],
      resumo: "ok",
    });
    expect(lido?.mudancas.map((m) => m.area)).toEqual(["administracao", "linguagens", null]);
  });

  it("cérebro registra conceito nas áreas novas", () => {
    const c = registrarAula(cerebroVazio(0), { area: "economia", aula: "Juros", conceitos: ["Selic"] }, 1000);
    expect(c.conceitos[0]?.area).toBe("economia");
  });
});

describe("perfil explícito do aluno", () => {
  it("declara, corrige, limita e entra no contexto da LIA", () => {
    const c = definirPerfil(cerebroVazio(0), {
      objetivo: "Estágio remoto",
      minutosPorDia: 9999,
      jeitoDeAprender: "Exemplo antes da teoria",
      prazo: "Dezembro",
    }, 5000);
    expect(c.perfil?.minutosPorDia).toBe(600);
    const contexto = contextoDoCerebro(c);
    expect(contexto).toMatch(/objetivo declarado: Estágio remoto/);
    expect(contexto).toMatch(/600 min\/dia/);
  });

  it("cérebro antigo sem perfil nasce vazio, sem quebrar", () => {
    const antigo = { versao: 1, lembrancas: [], conceitos: [], eventos: [], consolidadoEm: null, consolidacoes: [], atualizadoEm: 1 };
    expect(lerCerebro(antigo)?.perfil?.objetivo).toBe("");
    expect(lerPerfil("lixo").minutosPorDia).toBeNull();
  });
});

describe("primeira abertura guiada e lembrete de backup", () => {
  it("guia só para quem chegou agora; quem já usa não é travado", () => {
    expect(deveMostrarGuia({ temChave: false, temDiagnostico: false })).toBe(true);
    expect(deveMostrarGuia({ temChave: true, temDiagnostico: false })).toBe(false);
    expect(deveMostrarGuia({ temChave: false, temDiagnostico: true })).toBe(false);
    concluirGuia();
    expect(deveMostrarGuia({ temChave: false, temDiagnostico: false })).toBe(false);
  });

  it("lembrete só com estudo guardado e tempo sem backup, sem gastar cota", () => {
    const agora = 100 * 24 * 60 * 60 * 1000;
    expect(deveLembrarBackup({ temEstudoGuardado: false }, agora)).toBe(false);
    expect(deveLembrarBackup({ temEstudoGuardado: true }, agora)).toBe(true);
    registrarBackup(agora);
    expect(deveLembrarBackup({ temEstudoGuardado: true }, agora + 1000)).toBe(false);
    expect(deveLembrarBackup({ temEstudoGuardado: true }, agora + 20 * 24 * 60 * 60 * 1000)).toBe(true);
    dispensarLembreteDeBackup(agora + 20 * 24 * 60 * 60 * 1000);
    expect(deveLembrarBackup({ temEstudoGuardado: true }, agora + 21 * 24 * 60 * 60 * 1000)).toBe(false);
  });
});

describe("Modo Criador — potencial máximo honesto", () => {
  it("escolhe o gratuito mais forte no ar; nunca modelo pago", () => {
    const catalogo = {
      atualizadoEm: 0,
      filas: { json: [], texto: [] },
      motores: [
        { id: "pago/forte", nome: "Pago", contexto: 2_000_000, json: true, raciocinioObrigatorio: false, expiraEm: null, saude: "no-ar" as const, uptime: 100, papel: null },
        { id: "a/medio:free", nome: "Médio", contexto: 256_000, json: true, raciocinioObrigatorio: false, expiraEm: null, saude: "no-ar" as const, uptime: 99, papel: null },
        { id: "b/grande:free", nome: "Grande", contexto: 1_000_000, json: false, raciocinioObrigatorio: false, expiraEm: null, saude: "no-ar" as const, uptime: 90, papel: null },
        { id: "c/fora:free", nome: "Fora", contexto: 2_000_000, json: false, raciocinioObrigatorio: false, expiraEm: null, saude: "fora" as const, uptime: 0, papel: null },
      ],
    };
    expect(motorMaisForte(catalogo)).toBe("b/grande:free");
    expect(motorMaisForte(null)).toMatch(/:free$/);
  });

  it("contexto completo leva perfil e lembranças", () => {
    const c = definirPerfil(cerebroVazio(0), {
      objetivo: "Criar meu mapa", minutosPorDia: 90, jeitoDeAprender: "Praticando", prazo: "",
    }, 1000);
    expect(contextoCompletoDoCerebro(c)).toMatch(/objetivo: Criar meu mapa/);
  });
});

describe("aba do criador", () => {
  it("versão, crédito solo e links do projeto, PT e EN", () => {
    expect(VERSAO_ATUAL).toBe("3.4.0");
    expect(CRIADOR.nome).toContain("GiddyZero15");
    expect(CRIADOR.nome).toContain("Igor Lima Oliveira");
    expect(CRIADOR.repositorio).toContain("github.com/GiddyZero15/astraschool-v3");
    expect(CRIADOR.instalacao).toContain("baixar.html");
    expect(NOVIDADES_DA_VERSAO.pt.length).toBe(NOVIDADES_DA_VERSAO.en.length);
    expect(NOVIDADES_DA_VERSAO.pt.join(" ")).toMatch(/nada foi cortado/i);
  });
});
