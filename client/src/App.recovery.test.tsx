import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./components/CodeLab", () => ({ CodeLab: () => <div>Laboratório</div> }));

const savedModule = { id: "atlas-1-vendas", version: "1.0.0", createdAt: 1, status: "ready", intent: { objective: "Analisar vendas", context: "CSV", availableInputs: ["vendas"], constraints: [], expectedResult: "queda explicada", successCriteria: ["tendência"], missingInformation: [] }, identity: { name: "Analisador persistido de vendas", purpose: "Avaliar queda", description: "Compara semanas.", category: "Análise" }, inputs: [{ name: "vendas", type: "tabela", required: true, format: "CSV", description: "Histórico", defaultValue: null }], processing: ["Agrupar", "Comparar"], rules: [{ name: "Queda", condition: "receita cai", behavior: "sinalizar" }], outputs: [{ name: "alertas", type: "lista", format: "JSON", description: "Produtos em queda", condition: "quando cair" }], flow: { input: "CSV", processing: "comparar", rules: "queda", result: "alertas" }, dependencies: [], validation: { completeInputs: true, coherentProcessing: true, completeRules: true, matchingOutputs: true, missingDependencies: [], runnable: true, summary: "Válido." } };

describe("recuperação do Atlas", () => {
  beforeEach(() => { localStorage.clear(); localStorage.setItem("astraschool.atlas.dynamic.modules", JSON.stringify([savedModule])); });
  it("recupera um módulo construído anteriormente sem recorrer a catálogo predefinido", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /construir módulo/i }));
    expect(screen.getAllByText(/analisador persistido de vendas/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/caminho do módulo/i)).toBeInTheDocument();
    // A ficha do aluno na coluna esquerda continua identificando a sessão —
    // o subtítulo virou nível e linguagem no redesenho.
    expect(screen.getByText(/INICIANTE · PYTHON/i)).toBeInTheDocument();
  });
});
