import React from "react";
import { useState } from "react";
import { Check, Cpu, ExternalLink, KeyRound, ShieldCheck, SlidersHorizontal, Trash2, X, Zap } from "lucide-react";
import { getLiaSettings, LIASettings, saveLiaSettings } from "../lib/liaRuntime";
import { MOTORES, motorVivo, type MotorDoCatalogo } from "@shared/liaMotores";
import { useMotores } from "../lib/motoresCatalogo";
import { CabecalhoDoCatalogo, DetalhesDoMotor, FilaDeMotores } from "./CatalogoDeMotores";
import { MODO_INDEPENDENTE } from "../lib/runtimeMode";
import {
  apagarChaveOpenRouter,
  assinarChaveOpenRouter,
  chaveOpenRouter,
  persistenciaDaChave,
  salvarChaveOpenRouter,
  temChaveOpenRouter,
  testarChaveOpenRouter,
  type PersistenciaDaChave,
} from "../lib/openRouterKey";
import {
  LIMITE_DIARIO_COM_CREDITOS,
  LIMITE_DIARIO_SEM_CREDITOS,
  LIMITE_POR_MINUTO,
  buscarCotaOficial,
  pedidosLocaisHoje,
  textoQuandoZera,
  type CotaOficial,
} from "../lib/cotaLia";

/**
 * Escolha do motor da LIA.
 *
 * No PC, a chave fica no servidor. No celular independente, a pessoa informa
 * a própria chave nesta tela e ela fica só naquele aparelho/navegador. Nos
 * dois modos, aqui também se escolhe o motor por tipo de tarefa.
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

/**
 * Medidor da cota gratuita: o aluno enxerga o limite antes de bater nele.
 * Número oficial do OpenRouter quando ele informa; senão, estimativa local
 * rotulada como estimativa — nunca disfarçada de oficial.
 */
function MedidorDeCota({ configurada }: { configurada: boolean }) {
  const [oficial, setOficial] = useState<CotaOficial | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [jaConferiu, setJaConferiu] = useState(false);

  const conferir = React.useCallback(async () => {
    setConferindo(true);
    try {
      setOficial(await buscarCotaOficial());
    } finally {
      setConferindo(false);
      setJaConferiu(true);
    }
  }, []);

  React.useEffect(() => {
    if (configurada) void conferir();
  }, [configurada, conferir]);

  if (!configurada) return null;
  const locais = pedidosLocaisHoje();
  const usados = oficial ? Math.max(oficial.usados, locais) : locais;
  const limite = oficial?.limite ?? LIMITE_DIARIO_SEM_CREDITOS;
  const restantes = Math.max(0, limite - usados);
  const percentual = Math.min(100, Math.round((usados / limite) * 100));

  return (
    <div className="lia-cota" role="status" aria-label="Cota gratuita de hoje">
      <div className="lia-cota-topo">
        <b>{usados} de {limite} pedidos gratuitos hoje</b>
        <button type="button" onClick={() => void conferir()} disabled={conferindo}>
          {conferindo ? "Conferindo…" : "Atualizar"}
        </button>
      </div>
      <div className="lia-cota-barra" aria-hidden="true">
        <span style={{ width: `${percentual}%` }} className={restantes <= 10 ? "acabando" : undefined} />
      </div>
      <p>
        {oficial
          ? `Contador oficial da sua conta no OpenRouter. Restam ${restantes} hoje; ${textoQuandoZera()}.`
          : jaConferiu
            ? `Estimativa deste aparelho (o OpenRouter não informou o contador agora). Restam cerca de ${restantes}; ${textoQuandoZera()}.`
            : "Conferindo o contador na sua conta…"}
      </p>
      <p>
        Os motores gratuitos têm limite por conta: {LIMITE_POR_MINUTO} pedidos por minuto e {LIMITE_DIARIO_SEM_CREDITOS} por dia
        para quem nunca comprou créditos — tentativa que falha também conta, e trocar de motor não renova a cota.
        Quem compra US$ 10 em créditos uma única vez (não é assinatura) sobe para {LIMITE_DIARIO_COM_CREDITOS} pedidos gratuitos por dia;
        os pedidos gratuitos não gastam esses créditos. É opcional: sem comprar nada, o AstraSchool continua funcionando,
        só com o limite diário acima.{" "}
        <a href="https://openrouter.ai/settings/credits" target="_blank" rel="noopener noreferrer">
          Ver créditos no OpenRouter <ExternalLink size={12} aria-hidden="true" />
        </a>
      </p>
    </div>
  );
}

function ConfiguracaoDaChave({ registrarSalvarPendente }: { registrarSalvarPendente: (salvar: (() => boolean) | null) => void }) {
  const [configurada, setConfigurada] = useState(() => temChaveOpenRouter());
  const [persistencia, setPersistencia] = useState<PersistenciaDaChave>(() => persistenciaDaChave() ?? "aparelho");
  const [novaChave, setNovaChave] = useState("");
  const [mensagem, setMensagem] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);
  const [testando, setTestando] = useState(false);

  React.useEffect(() => assinarChaveOpenRouter(() => {
    setConfigurada(temChaveOpenRouter());
    setPersistencia(persistenciaDaChave() ?? "aparelho");
  }), []);

  // O botão Salvar do rodapé também vale para a chave digitada aqui: ninguém
  // deve fechar a janela achando que salvou e perder a chave colada.
  React.useEffect(() => {
    registrarSalvarPendente(() => {
      try {
        if (novaChave.trim()) {
          salvarChaveOpenRouter(novaChave, persistencia);
          setNovaChave("");
        } else if (configurada && persistenciaDaChave() !== persistencia) {
          const atual = chaveOpenRouter();
          if (atual) salvarChaveOpenRouter(atual, persistencia);
        }
        return true;
      } catch (erro) {
        setMensagem({ tom: "erro", texto: erro instanceof Error ? erro.message : "Não consegui guardar a chave." });
        return false;
      }
    });
    return () => registrarSalvarPendente(null);
  }, [novaChave, persistencia, configurada, registrarSalvarPendente]);

  function salvar() {
    try {
      salvarChaveOpenRouter(novaChave, persistencia);
      setNovaChave("");
      setMensagem({ tom: "ok", texto: persistencia === "aparelho" ? "Chave guardada neste aparelho." : "Chave guardada só nesta sessão." });
    } catch (erro) {
      setMensagem({ tom: "erro", texto: erro instanceof Error ? erro.message : "Não consegui guardar a chave." });
    }
  }

  async function testar() {
    setTestando(true);
    setMensagem(null);
    try {
      if (novaChave.trim()) salvarChaveOpenRouter(novaChave, persistencia);
      await testarChaveOpenRouter();
      setNovaChave("");
      setMensagem({ tom: "ok", texto: "Chave conferida no OpenRouter. A LIA já pode responder neste aparelho." });
    } catch (erro) {
      setMensagem({ tom: "erro", texto: erro instanceof Error ? erro.message : "Não consegui conferir a chave." });
    } finally {
      setTestando(false);
    }
  }

  function apagar() {
    apagarChaveOpenRouter();
    setNovaChave("");
    setMensagem({ tom: "ok", texto: "Chave apagada deste aparelho. A LIA fica pausada até você informar outra." });
  }

  return (
    <section className="lia-chave" aria-label="Sua chave do OpenRouter">
      <div className="lia-chave-topo">
        <KeyRound size={18} aria-hidden="true" />
        <div>
          <b>{configurada ? "Sua chave está configurada" : "Falta a sua chave da LIA"}</b>
          <p>
            Neste modo não há servidor do AstraSchool: o celular fala direto com o OpenRouter usando a sua conta.
            Os motores mostrados abaixo são gratuitos, mas o uso conta na sua cota e qualquer crédito consumido é da sua conta.
          </p>
        </div>
      </div>

      <label className="lia-chave-campo">
        <span>{configurada ? "Trocar a chave" : "Chave do OpenRouter"}</span>
        <input
          type="password"
          value={novaChave}
          onChange={(event) => setNovaChave(event.target.value)}
          placeholder={configurada ? "Cole uma nova chave para trocar" : "Cole a chave criada no OpenRouter"}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </label>

      <div className="lia-chave-persistencia" role="radiogroup" aria-label="Onde guardar a chave">
        <label>
          <input type="radio" name="persistencia-chave" checked={persistencia === "aparelho"} onChange={() => setPersistencia("aparelho")} />
          <span><b>Lembrar neste aparelho</b><small>Continua depois de fechar o app, neste navegador.</small></span>
        </label>
        <label>
          <input type="radio" name="persistencia-chave" checked={persistencia === "sessao"} onChange={() => setPersistencia("sessao")} />
          <span><b>Só nesta sessão</b><small>Some ao fechar o navegador/app.</small></span>
        </label>
      </div>

      <p className="lia-chave-aviso">
        <ShieldCheck size={15} aria-hidden="true" />
        <span>
          A chave fica só neste aparelho/navegador, fora do backup. Ela não vai para o GitHub nem para um servidor do AstraSchool.
          Para se proteger, crie a chave com limite de gasto no OpenRouter.
        </span>
      </p>

      <div className="lia-chave-acoes">
        <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer">
          Criar ou ver minha chave <ExternalLink size={13} aria-hidden="true" />
        </a>
        <button type="button" onClick={salvar} disabled={!novaChave.trim()}>Salvar chave</button>
        <button type="button" onClick={() => void testar()} disabled={testando || (!configurada && !novaChave.trim())}>
          {testando ? "Conferindo…" : "Salvar e testar"}
        </button>
        {configurada && (
          <button type="button" className="perigo" onClick={apagar}><Trash2 size={14} aria-hidden="true" /> Apagar chave</button>
        )}
      </div>
      {mensagem && <p className={`lia-chave-mensagem ${mensagem.tom}`} role="status">{mensagem.texto}</p>}
      <MedidorDeCota configurada={configurada} />
    </section>
  );
}

export function LiaConfigPanel({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const salvarChavePendente = React.useRef<(() => boolean) | null>(null);
  const registrarSalvarPendente = React.useCallback((salvar: (() => boolean) | null) => {
    salvarChavePendente.current = salvar;
  }, []);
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
    if (MODO_INDEPENDENTE && salvarChavePendente.current && !salvarChavePendente.current()) return;
    const roles = Object.fromEntries(ROLES.map((role) => [role.id, motorVivo(draft.roles?.[role.id])])) as LIASettings["roles"];
    saveLiaSettings({ ...draft, model: selected || undefined, auto, roles });
    onSaved();
    onClose();
  }

  return (
    <div className="lia-config-backdrop" role="dialog" aria-modal="true" aria-label={MODO_INDEPENDENTE ? "Chave e motor da LIA" : "Motor da LIA"}>
      <section className="lia-config">
        <header>
          <div>
            <span><SlidersHorizontal size={14} /> {MODO_INDEPENDENTE ? "CHAVE E MOTOR DA LIA" : "MOTOR DA LIA"}</span>
            <h3>{MODO_INDEPENDENTE ? "Sua chave e o cérebro da LIA" : "Qual cérebro a LIA usa"}</h3>
          </div>
          <button onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </header>

        {MODO_INDEPENDENTE ? (
          <>
            <ConfiguracaoDaChave registrarSalvarPendente={registrarSalvarPendente} />
            <p>Os motores abaixo são os gratuitos do catálogo. No Automático a LIA escolhe sozinha; escolha um motor só se quiser fixar.</p>
          </>
        ) : (
          <p>
            Todos os motores são gratuitos e já vêm configurados — você não precisa cadastrar nada.
            No Automático a LIA escolhe sozinha; escolha um motor só se quiser fixar.
          </p>
        )}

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
          <button className="lia-config-save" onClick={save}><Check size={16} /> {MODO_INDEPENDENTE ? "Salvar chave e motor" : "Salvar"}</button>
        </footer>
      </section>
    </div>
  );
}
