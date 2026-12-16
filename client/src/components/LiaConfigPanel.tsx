import React from "react";
import { useState } from "react";
import { Check, Cpu, SlidersHorizontal, X, Zap } from "lucide-react";
import { getLiaSettings, LIASettings, saveLiaSettings } from "../lib/liaRuntime";
import { MOTORES, motorVivo, type MotorDoCatalogo } from "@shared/liaMotores";
import { useMotores } from "../lib/motoresCatalogo";
import { CabecalhoDoCatalogo, DetalhesDoMotor, FilaDeMotores } from "./CatalogoDeMotores";

/**
 * Escolha do motor da LIA.
 *
 * O aluno não digita chave nenhuma — elas ficam no servidor. Aqui ele só
 * escolhe entre os motores disponíveis, com uma descrição do que cada um faz
 * melhor, e opcionalmente fixa um motor por tipo de tarefa.
 *
 * A lista é a do OpenRouter AGORA, não uma lista escrita à mão: motor gratuito
 * some sem aviso, e mostrar um que saiu do ar seria convidar o aluno a escolhê-lo.
 */

type Engine = { id: string; name: string; note: string; badge?: string; vivo?: MotorDoCatalogo; saiu?: boolean };

/**
 * "Automático" não é um motor: é deixar cada tarefa ir para o melhor motor
 * medido para ela. Antes não existia esta opção — salvar a tela gravava o
 * primeiro motor da lista mesmo sem o aluno escolher nada, e foi assim que o
 * padrão antigo ficou preso no navegador de quem abriu esta janela uma vez.
 */
const AUTOMATICO: Engine = {
  id: "",
  name: "Automático",
  note: "Cada tarefa vai para o melhor motor medido: Estruturado monta módulos e aulas, Profundo explica e revisa código, Ágil conversa. Se um falhar ou sair do ar, outro assume sozinho.",
  badge: "recomendado",
};

const ROLES = [
  { id: "fast" as const, label: "Conversa e dicas" },
  { id: "code" as const, label: "Código e revisão" },
  { id: "reasoning" as const, label: "Raciocínio e avaliação" },
  { id: "cheap" as const, label: "Resumos" },
];

/** Os motores medidos primeiro, com o estado ao vivo; depois os outros gratuitos do catálogo. */
export function motoresParaEscolher(catalogo: { motores: MotorDoCatalogo[] } | null): Engine[] {
  const porId = new Map((catalogo?.motores ?? []).map((m) => [m.id, m]));
  const medidos: Engine[] = MOTORES.map((motor) => ({
    id: motor.id,
    name: motor.nome,
    note: motor.nota,
    badge: motor.selo,
    vivo: porId.get(motor.id),
    // Só dá para afirmar que saiu quando a lista carregou.
    saiu: Boolean(catalogo) && !porId.has(motor.id),
  }));
  const outros: Engine[] = (catalogo?.motores ?? [])
    .filter((m) => !MOTORES.some((medido) => medido.id === m.id))
    .map((m) => ({
      id: m.id,
      name: m.nome,
      note: m.json ? "Gratuito do catálogo, ainda não medido aqui. Aceita formato estruturado." : "Gratuito do catálogo, ainda não medido aqui. Bom só para conversa e explicação.",
      vivo: m,
    }));
  return [...medidos, ...outros];
}

export function LiaConfigPanel({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState<LIASettings>(() => getLiaSettings());
  const [abertoAntes, setAbertoAntes] = useState(open);
  const { catalogo, carregando, erro, atualizar } = useMotores();

  // Reabrir a janela recomeça do que está salvo, não do rascunho abandonado.
  if (open !== abertoAntes) {
    setAbertoAntes(open);
    if (open) setDraft(getLiaSettings());
  }

  if (!open) return null;

  const engines = motoresParaEscolher(catalogo);
  const nomes = new Map(engines.map((e) => [e.id, e.name]));
  // Motor gravado que saiu do ar aparece como Automático, que é o que vale na prática.
  const selected = motorVivo(draft.model) ?? "";
  const auto = draft.auto !== false;

  function save() {
    const roles = Object.fromEntries(ROLES.map((role) => [role.id, motorVivo(draft.roles?.[role.id])])) as LIASettings["roles"];
    saveLiaSettings({ ...draft, model: selected || undefined, auto, roles });
    onSaved();
    onClose();
  }

  return (
    <div className="lia-config-backdrop" role="dialog" aria-modal="true" aria-label="Motor da LIA">
      <section className="lia-config">
        <header>
          <div>
            <span><SlidersHorizontal size={14} /> MOTOR DA LIA</span>
            <h3>Qual cérebro a LIA usa</h3>
          </div>
          <button onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </header>

        <p>
          Todos os motores são gratuitos e já vêm configurados — você não precisa cadastrar nada.
          No Automático a LIA escolhe sozinha; escolha um motor só se quiser fixar.
        </p>

        <CabecalhoDoCatalogo catalogo={catalogo} carregando={carregando} erro={erro} onAtualizar={atualizar} />
        {catalogo && (
          <div className="motores-filas">
            <div><span>Módulos e aulas agora:</span> <FilaDeMotores catalogo={catalogo} tipo="json" nomes={nomes} /></div>
            <div><span>Explicações agora:</span> <FilaDeMotores catalogo={catalogo} tipo="texto" nomes={nomes} /></div>
          </div>
        )}

        <div className="engine-list">
          {[AUTOMATICO, ...engines].map((engine) => (
            <button
              key={engine.id || "automatico"}
              type="button"
              className={`engine ${selected === engine.id ? "active" : ""}${engine.saiu ? " saiu" : ""}`}
              onClick={() => setDraft((current) => ({ ...current, model: engine.id || undefined }))}
              disabled={engine.saiu}
              title={engine.saiu ? "Este motor saiu do plano gratuito do OpenRouter" : undefined}
            >
              <div className="engine-top">
                <Cpu size={15} />
                <b>{engine.name}</b>
                {engine.badge && <i className={`engine-badge b-${engine.badge}`}>{engine.badge}</i>}
                {selected === engine.id && <span className="engine-check"><Check size={14} /></span>}
              </div>
              <p>{engine.saiu ? "Saiu do plano gratuito do OpenRouter. A LIA já não usa este motor." : engine.note}</p>
              {engine.vivo && <DetalhesDoMotor motor={engine.vivo} />}
              {engine.id && <code>{engine.id.replace(":free", "")}</code>}
            </button>
          ))}
        </div>

        <label className="auto-route span-two">
          <input type="checkbox" checked={auto} onChange={(event) => setDraft((current) => ({ ...current, auto: event.target.checked }))} />
          <span><Zap size={14} /> Trocar de motor automaticamente conforme a tarefa</span>
        </label>

        {auto && (
          <div className="lia-roles">
            <b>Motor por tipo de tarefa (opcional)</b>
            <div>
              {ROLES.map((role) => (
                <label key={role.id}>
                  <span>{role.label}</span>
                  <select
                    value={motorVivo(draft.roles?.[role.id]) ?? ""}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, roles: { ...current.roles, [role.id]: event.target.value || undefined } }))
                    }
                  >
                    <option value="">{selected ? "Usar o escolhido acima" : "Melhor motor para a tarefa"}</option>
                    {engines.filter((engine) => !engine.saiu).map((engine) => (
                      <option key={engine.id} value={engine.id}>{engine.name}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}

        <footer>
          <button className="lia-config-cancel" onClick={onClose}>Cancelar</button>
          <button className="lia-config-save" onClick={save}><Check size={16} /> Salvar</button>
        </footer>
      </section>
    </div>
  );
}
