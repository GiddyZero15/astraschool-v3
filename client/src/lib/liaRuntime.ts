import { registrarChamada } from "./liaTelemetry";
import {
  MOTOR_ESTRUTURADO,
  MOTOR_POR_TAREFA,
  ajustarFila,
  entregaJson,
  filaDeMotores,
  motorVivo,
  raciocinioPara,
  type TarefaLia,
} from "@shared/liaMotores";
import { pareceJson } from "@shared/jsonRepair";
import { classificarFalha, lerErroDoCorpo } from "@shared/openRouterErros";
import { catalogoDeMotoresAtual } from "./motoresCatalogo";
import { chaveOpenRouter, salvarChaveOpenRouter } from "./openRouterKey";
import {
  dormir,
  ehCotaDiaria,
  ehLimitePorMinuto,
  esperaDoRetryAfter,
  guardarNoCache,
  registrarPedidoLocal,
  respostaDoCache,
  textoQuandoZera,
} from "./cotaLia";
import { BASE_DO_APP, MODO_INDEPENDENTE } from "./runtimeMode";

/** Nome legivel de cada tarefa, para a barra de status dizer o que aconteceu. */
const ROTULO_DA_TAREFA: Record<LiaTask, string> = {
  chat: "conversa",
  code: "análise de código",
  reasoning: "raciocínio",
  plan: "aula escrita",
  summary: "resumo",
};

export type LIASettings = {
  /** Campos antigos: a chave nunca fica nas configurações exportáveis. */
  apiKey?: string;
  fallbackApiKey?: string;
  apiKeys?: string[];
  model?: string;
  auto?: boolean;
  roles?: { code?: string; reasoning?: string; fast?: string; cheap?: string };
};

export type LiaTask = TarefaLia;
export type LiaMessage = { role: "system" | "user" | "assistant"; content: string };

export const V1_SETTINGS_KEY = "astraschool.ai.settings";

function semChaves(settings: LIASettings): LIASettings {
  const { apiKey: _apiKey, fallbackApiKey: _fallback, apiKeys: _apiKeys, ...limpas } = settings;
  return limpas;
}

export function getLiaSettings(): LIASettings {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(V1_SETTINGS_KEY) ?? "{}") as LIASettings;
    if (!parsed || typeof parsed !== "object") return {};
    const legada = [parsed.apiKey, parsed.fallbackApiKey, ...(parsed.apiKeys ?? [])]
      .find((chave): chave is string => typeof chave === "string" && chave.trim().length >= 20);
    const limpas = semChaves(parsed);
    if (legada) {
      // Versões antigas podiam deixar a chave nas configurações, que entram no
      // backup. No modo independente ela muda para a casa própria; nos dois
      // modos, sai daqui na primeira leitura.
      if (MODO_INDEPENDENTE && !chaveOpenRouter()) {
        try { salvarChaveOpenRouter(legada, "aparelho"); } catch { /* formato antigo inválido: só apaga */ }
      }
      window.localStorage.setItem(V1_SETTINGS_KEY, JSON.stringify(limpas));
    }
    return limpas;
  } catch {
    return {};
  }
}

export function saveLiaSettings(next: Partial<LIASettings>): LIASettings {
  const atuais = getLiaSettings();
  const merged = semChaves({ ...atuais, ...next, roles: { ...atuais.roles, ...next.roles } });
  window.localStorage.setItem(V1_SETTINGS_KEY, JSON.stringify(merged));
  return merged;
}

/**
 * O motor para trabalho que EXIGE JSON estruturado.
 *
 * Nem todo modelo sabe obedecer `json_schema`: medido, o `gpt-oss-20b`
 * respondia em prosa markdown mesmo com schema, e travava tentando. Quando o
 * aluno escolhe um desses como motor principal, um pedido que precisa de JSON
 * — a planilha, o Atlas — fica rodando ate estourar o tempo.
 *
 * Aqui a escolha do aluno e respeitada para conversa e codigo, mas trabalho
 * estruturado cai no motor que comprovadamente entrega JSON. (O servidor faz a
 * mesma troca sozinho; pedir certo daqui poupa uma tentativa.)
 */
export function modeloParaJson(settings: LIASettings): string {
  const escolhido = motorVivo(settings.model);
  return escolhido && entregaJson(escolhido) ? escolhido : MOTOR_ESTRUTURADO;
}

/**
 * Qual motor faz esta tarefa.
 *
 * Sem escolha do aluno, cada tarefa vai para o melhor motor medido para ela
 * (ver shared/liaMotores.ts). Motor gravado que saiu do ar é ignorado: antes,
 * quem tinha salvo o padrão antigo em "Motor da LIA" ficava pedindo um modelo
 * que responde 404 em toda chamada.
 */
export function pickLiaModel(settings: LIASettings, task: LiaTask): string {
  const escolhido = motorVivo(settings.model);
  const padrao = MOTOR_POR_TAREFA[task];
  if (settings.auto === false) return escolhido ?? padrao;
  const roles = settings.roles ?? {};
  const papel =
    task === "code" ? roles.code
    : task === "reasoning" || task === "plan" ? roles.reasoning
    : task === "summary" ? motorVivo(roles.cheap) ?? roles.fast
    : roles.fast;
  return motorVivo(papel) ?? escolhido ?? padrao;
}

/**
 * Lê o fluxo do modelo.
 *
 * Modelos de raciocínio mandam o "pensamento" num campo separado (`reasoning`)
 * antes da resposta. É esse texto que a tela mostra em "o que a LIA está
 * pensando" — pensamento de verdade, do próprio modelo, não frase inventada
 * para parecer que algo está acontecendo.
 */
export function parseStream(
  buffer: string,
  onDelta: (text: string) => void,
  onThinking?: (text: string) => void,
  /** Quem respondeu de fato — pode ser a reserva, não o motor pedido. */
  onModelo?: (modelo: string) => void,
  /** Erro que chegou no meio do fluxo, depois de a resposta já ter começado. */
  onErro?: (mensagem: string) => void,
) {
  const lines = buffer.split("\n");
  const tail = lines.pop() ?? "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith("data:")) continue;
    const body = line.slice(5).trim();
    if (!body || body === "[DONE]") continue;
    try {
      const json = JSON.parse(body) as { model?: string; error?: unknown; choices?: Array<{ delta?: { content?: string; reasoning?: string } }> };
      if (json.error && onErro) onErro(typeof json.error === "string" ? json.error : JSON.stringify(json.error));
      if (json.model && onModelo) onModelo(json.model);
      const delta = json.choices?.[0]?.delta;
      if (delta?.reasoning && onThinking) onThinking(delta.reasoning);
      if (delta?.content) onDelta(delta.content);
    } catch { /* o próximo evento pode completar o JSON */ }
  }
  return tail;
}

type PedidoLia = {
  model?: string;
  messages: LiaMessage[];
  temperature?: number;
  maxTokens?: number;
  responseFormat?: unknown;
  stream?: boolean;
  /** Aviso para a tela enquanto espera a fila do limite por minuto andar. */
  onAviso?: (texto: string) => void;
};

/** Cota do dia já bateu nesta sessão: nada de refazer pedido que vai falhar igual. */
let cotaDiariaEsgotada = false;

const OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions";
const TEMPO_LIMITE_MS = 90_000;

function sinalComPrazo(signal: AbortSignal | undefined, prazoMs: number) {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), prazoMs);
  const cancelar = () => controle.abort();
  if (signal?.aborted) controle.abort();
  else signal?.addEventListener("abort", cancelar, { once: true });
  return {
    signal: controle.signal,
    abortar: () => controle.abort(),
    expirou: () => controle.signal.aborted && !signal?.aborted,
    limpar: () => {
      clearTimeout(relogio);
      signal?.removeEventListener("abort", cancelar);
    },
  };
}

/** Espia o primeiro evento do fluxo para poder trocar de motor sem a tela ver. */
async function espiarFluxo(leitor: ReadableStreamDefaultReader<Uint8Array>) {
  const decodificador = new TextDecoder();
  const inicio: Uint8Array[] = [];
  let texto = "";
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) return { inicio, vazio: true as const };
    inicio.push(value);
    texto += decodificador.decode(value, { stream: true });
    const linhas = texto.split("\n");
    linhas.pop();
    for (const linha of linhas) {
      const evento = linha.trim();
      if (!evento.startsWith("data:")) continue;
      const corpo = evento.slice(5).trim();
      if (!corpo || corpo === "[DONE]") continue;
      return { inicio, vazio: false as const, erro: lerErroDoCorpo(corpo) };
    }
  }
}

function respostaDoFluxo(
  inicio: Uint8Array[],
  leitor: ReadableStreamDefaultReader<Uint8Array>,
  aoCancelar?: () => void,
): Response {
  const corpo = new ReadableStream<Uint8Array>({
    async start(controle) {
      try {
        for (const pedaco of inicio) controle.enqueue(pedaco);
        for (;;) {
          const { done, value } = await leitor.read();
          if (done) break;
          controle.enqueue(value);
        }
        controle.close();
      } catch (erro) {
        controle.error(erro);
      } finally {
        try { leitor.releaseLock(); } catch { /* já liberado no cancelamento */ }
        aoCancelar?.();
      }
    },
    async cancel() {
      aoCancelar?.();
      await leitor.cancel().catch(() => undefined);
      try { leitor.releaseLock(); } catch { /* já liberado */ }
    },
  });
  return new Response(corpo, { status: 200, headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
}

function defeitoDaResposta(
  corpo: string,
  precisaJson: boolean,
  aceitar?: (conteudo: string) => boolean,
): { status: number; mensagem: string } | null {
  const erro = lerErroDoCorpo(corpo);
  if (erro) return erro;
  let conteudo = "";
  try {
    const dados = JSON.parse(corpo) as { choices?: Array<{ message?: { content?: unknown } }> };
    conteudo = typeof dados.choices?.[0]?.message?.content === "string" ? dados.choices[0].message.content : "";
  } catch {
    return { status: 502, mensagem: "resposta ilegível" };
  }
  if (!conteudo.trim()) return { status: 502, mensagem: "resposta sem conteúdo" };
  if (precisaJson && !pareceJson(conteudo)) return { status: 502, mensagem: "resposta fora do formato pedido" };
  if (aceitar && !aceitar(conteudo)) return { status: 502, mensagem: "resposta fora do formato pedido" };
  return null;
}

function erroDireto(status: number, mensagem: string): Error {
  const falha = classificarFalha(status, mensagem);
  if (falha === "chave" || status === 401 || status === 403) {
    return new Error("O OpenRouter recusou a sua chave. Abra “Chave e motor da LIA”, confira a chave ou crie outra.");
  }
  if (status === 402) {
    return new Error("A sua conta do OpenRouter ficou sem créditos para este pedido. Veja o saldo ou tente um motor gratuito mais tarde.");
  }
  if (falha === "cota" || status === 429) {
    if (ehLimitePorMinuto(mensagem)) {
      return new Error("Muitos pedidos à LIA em sequência (limite de 20 por minuto dos motores gratuitos). Espere um minuto e tente de novo.");
    }
    return new Error(
      `A cota gratuita da sua conta do OpenRouter acabou por hoje — ${textoQuandoZera()}. ` +
        "Sem IA continuam funcionando: suas aulas e módulos salvos, revisão espaçada, laboratório, agenda, finanças e planilha. " +
        "Em “Chave e motor da LIA” você vê o contador e o caminho oficial para aumentar o limite.",
    );
  }
  if (status === 504) return new Error("A LIA demorou demais para responder. Tente de novo em instantes ou escolha outro motor.");
  return new Error("A LIA não conseguiu responder agora. Continue com o material salvo e tente novamente em alguns instantes.");
}

/**
 * Modo independente: o celular chama o OpenRouter com a chave da pessoa.
 * Só motores `:free` entram na fila — a tela não oferece modelo pago e uma
 * configuração antiga não pode transformar o uso em cobrança surpresa.
 */
async function chamarOpenRouterDireto(
  pedido: PedidoLia,
  signal?: AbortSignal,
  aceitar?: (conteudo: string) => boolean,
): Promise<Response> {
  const chave = chaveOpenRouter();
  if (!chave) {
    throw new Error("Configure a sua chave do OpenRouter em “Chave e motor da LIA” para usar a LIA neste aparelho.");
  }
  const precisaJson = Boolean(pedido.responseFormat);
  const catalogo = catalogoDeMotoresAtual();
  const motores = ajustarFila(filaDeMotores(pedido.model, precisaJson), precisaJson, catalogo)
    .filter((motor) => motor.endsWith(":free"));
  const fila = motores.length ? motores : filaDeMotores(undefined, precisaJson);
  let ultimo: { status: number; mensagem: string } = { status: 502, mensagem: "" };
  let jaEsperouAFila = false;

  for (let indice = 0; indice < fila.length; indice++) {
    const motor = fila[indice]!;
    const prazo = sinalComPrazo(signal, TEMPO_LIMITE_MS);
    let fluxoEntregue = false;
    const obrigatorio = catalogo?.motores.find((item) => item.id === motor)?.raciocinioObrigatorio ?? false;
    const raciocinio = raciocinioPara(motor, precisaJson, obrigatorio);
    try {
      // Tentativa que falha também conta na cota: o contador local anda
      // antes de saber o resultado, igual ao OpenRouter.
      registrarPedidoLocal();
      const resposta = await fetch(OPENROUTER_CHAT_URL, {
        method: "POST",
        signal: prazo.signal,
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${chave}`,
          "Content-Type": "application/json",
          "HTTP-Referer": `${window.location.origin}${BASE_DO_APP}`,
          "X-Title": "AstraSchool",
        },
        body: JSON.stringify({
          model: motor,
          messages: pedido.messages,
          temperature: typeof pedido.temperature === "number" ? pedido.temperature : 0.55,
          max_tokens: typeof pedido.maxTokens === "number" ? pedido.maxTokens : 2200,
          ...(pedido.responseFormat ? { response_format: pedido.responseFormat } : {}),
          ...(raciocinio ? { reasoning: raciocinio } : {}),
          stream: Boolean(pedido.stream),
        }),
      });

      let defeito: { status: number; mensagem: string } | null = null;
      if (!resposta.ok) {
        const corpo = await resposta.text().catch(() => "");
        defeito = lerErroDoCorpo(corpo) ?? { status: resposta.status, mensagem: corpo.slice(0, 300) };
        defeito.status = resposta.status;
      } else if (pedido.stream) {
        if (!resposta.body) {
          defeito = { status: 502, mensagem: "fluxo sem corpo" };
        } else {
          const leitor = resposta.body.getReader();
          const espiado = await espiarFluxo(leitor);
          if (espiado.vazio) defeito = { status: 502, mensagem: "fluxo vazio" };
          else if (espiado.erro) defeito = espiado.erro;
          if (defeito) {
            await leitor.cancel().catch(() => undefined);
            leitor.releaseLock();
          } else {
            fluxoEntregue = true;
            return respostaDoFluxo(espiado.inicio, leitor, () => {
              prazo.abortar();
              prazo.limpar();
            });
          }
        }
      } else {
        const corpo = await resposta.text();
        defeito = defeitoDaResposta(corpo, precisaJson, aceitar);
        if (!defeito) {
          return new Response(corpo, { status: 200, headers: { "Content-Type": "application/json" } });
        }
      }

      ultimo = defeito;
      // 429 do minuto não é cota acabada: espera a fila andar (respeitando
      // Retry-After) e tenta UMA vez. Repetir sem esperar só queima cota.
      if (defeito.status === 429 && ehLimitePorMinuto(defeito.mensagem) && !jaEsperouAFila) {
        jaEsperouAFila = true;
        const espera = esperaDoRetryAfter(resposta.headers.get("retry-after"));
        pedido.onAviso?.("Muitos pedidos em sequência — a LIA está esperando a fila andar para tentar de novo…");
        await dormir(espera, signal);
        indice--; // mesmo motor, última tentativa
        continue;
      }
      if (defeito.status === 429 && ehCotaDiaria(defeito.mensagem)) cotaDiariaEsgotada = true;
      const falha = classificarFalha(defeito.status, defeito.mensagem);
      // Chave, saldo e cota são da conta: trocar de motor só gastaria tempo.
      if (falha !== "motor" || defeito.status === 402) throw erroDireto(defeito.status, defeito.mensagem);
    } catch (erro) {
      if (signal?.aborted) throw erro;
      if (erro instanceof Error && /OpenRouter recusou|sem créditos|cota gratuita|Muitos pedidos/.test(erro.message)) throw erro;
      ultimo = {
        status: prazo.expirou() ? 504 : 502,
        mensagem: prazo.expirou() ? "tempo esgotado" : "rede",
      };
      // Falha de rede/CORS não é do motor: repetir em todos só demora.
      if (!prazo.expirou()) {
        throw new Error("Não consegui falar com o OpenRouter a partir deste aparelho. Confira a internet e tente de novo.");
      }
    } finally {
      // No fluxo entregue, o prazo/cancelamento vive até a tela consumir ou
      // cancelar a resposta; limpar aqui desligaria o timeout no meio.
      if (!fluxoEntregue) prazo.limpar();
    }
  }
  throw erroDireto(ultimo.status, ultimo.mensagem);
}

/**
 * Toda conversa com a LIA passa por aqui.
 *
 * No PC, o servidor local esconde a chave. No modo independente, a chamada vai
 * direto do celular ao OpenRouter com a chave da pessoa.
 */
async function chamarLia(
  corpo: PedidoLia,
  signal?: AbortSignal,
  aceitar?: (conteudo: string) => boolean,
): Promise<Response> {
  if (MODO_INDEPENDENTE) return chamarOpenRouterDireto(corpo, signal, aceitar);
  try {
    return await fetch("/api/lia", { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  } catch (error) {
    // Cancelamento pedido pela própria tela não é falha: deixa passar.
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Não consegui falar com o ASTRASCHOOL nesta máquina. Veja se a janela preta do atalho continua aberta e tente de novo.");
  }
}

/** Aproveita a explicação que o servidor mandou, em vez de uma frase genérica. */
async function erroDoServidor(response: Response, padrao: string): Promise<Error> {
  const falha = await response.json().catch(() => ({})) as { error?: string };
  return new Error(falha.error || padrao);
}

export async function streamWithLia(input: { task: LiaTask; messages: LiaMessage[]; onDelta: (text: string) => void; onThinking?: (text: string) => void; signal?: AbortSignal; maxTokens?: number; responseFormat?: unknown }) {
  // A telemetria da tela sai daqui: sem medir na chamada real, os numeros do
  // painel seriam enfeite.
  const comecou = Date.now();
  const response = await chamarLia({
    model: pickLiaModel(getLiaSettings(), input.task),
    messages: input.messages,
    temperature: input.task === "reasoning" ? 0.35 : 0.55,
    // modelos de raciocínio gastam parte do orçamento "pensando": sem folga,
    // a resposta chega cortada no meio de uma seção
    maxTokens: input.maxTokens ?? (input.task === "reasoning" ? 7000 : 3000),
    responseFormat: input.responseFormat,
    stream: true,
    onAviso: input.onThinking,
  }, input.signal);
  if (!response.ok) throw await erroDoServidor(response, "A LIA não conseguiu responder agora.");
  if (!response.body) return retryWithoutStream(input);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let modelo = pickLiaModel(getLiaSettings(), input.task);
  let interrompida = false;
  const anotarModelo = (m: string) => { modelo = m; };
  const anotarErro = () => { interrompida = true; };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = parseStream(buffer, (delta) => { text += delta; input.onDelta(delta); }, input.onThinking, anotarModelo, anotarErro);
    }
    buffer += decoder.decode();
    parseStream(`${buffer}\n`, (delta) => { text += delta; input.onDelta(delta); }, input.onThinking, anotarModelo, anotarErro);
  } finally { reader.releaseLock(); }
  // Nem todo modelo entrega texto em fluxo. Em vez de acusar "a LIA não
  // respondeu", refazemos a mesma pergunta sem streaming.
  if (!text.trim()) return retryWithoutStream(input);
  // Cortada no meio: antes o pedaço era devolvido como se fosse a resposta
  // inteira — uma aula sem as seções finais, uma explicação parando no meio
  // da frase. Melhor dizer que cortou e deixar quem chamou tentar de novo.
  if (interrompida) throw new Error("A resposta da LIA foi interrompida no meio. Tente de novo.");
  registrarChamada({ ms: Date.now() - comecou, rotulo: ROTULO_DA_TAREFA[input.task], modelo });
  return { text, model: modelo };
}

async function retryWithoutStream(input: { task: LiaTask; messages: LiaMessage[]; onDelta: (text: string) => void; signal?: AbortSignal; maxTokens?: number; responseFormat?: unknown }) {
  // Fluxo vazio depois de cota diária esgotada: refazer sem streaming é um
  // segundo pedido condenado — tentativa falha também conta.
  if (cotaDiariaEsgotada) throw erroDireto(429, "daily quota");
  const result = await completeWithLia({ task: input.task, messages: input.messages, maxTokens: input.maxTokens, responseFormat: input.responseFormat, signal: input.signal });
  input.onDelta(result.text);
  return { text: result.text, model: result.model };
}

export async function completeWithLia(input: { task: LiaTask; messages: LiaMessage[]; temperature?: number; maxTokens?: number; responseFormat?: unknown; model?: string; signal?: AbortSignal; aceitar?: (conteudo: string) => boolean; cacheavel?: boolean }) {
  // Resposta repetível idêntica não gasta cota duas vezes. Só quem pede
  // explicitamente entra no cache (explicação, revisão, correção iguais);
  // aula nova continua sendo pedido novo.
  const assinaturaDoPedido = input.cacheavel
    ? JSON.stringify({ task: input.task, messages: input.messages, responseFormat: input.responseFormat ?? null })
    : null;
  if (assinaturaDoPedido) {
    const guardada = respostaDoCache(assinaturaDoPedido);
    if (guardada && (!input.aceitar || input.aceitar(guardada.texto))) {
      return { text: guardada.texto, model: guardada.modelo, usage: undefined };
    }
  }
  const comecou = Date.now();
  const response = await chamarLia({
    model: input.model || pickLiaModel(getLiaSettings(), input.task),
    messages: input.messages,
    temperature: input.temperature,
    maxTokens: input.maxTokens,
    responseFormat: input.responseFormat,
    stream: false,
  }, input.signal, input.aceitar);
  if (!response.ok) throw await erroDoServidor(response, "A LIA não conseguiu preparar a aula agora.");
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }>; model?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("A LIA não retornou conteúdo.");
  if (assinaturaDoPedido) guardarNoCache(assinaturaDoPedido, text, data.model || pickLiaModel(getLiaSettings(), input.task));
  registrarChamada({
    ms: Date.now() - comecou,
    rotulo: ROTULO_DA_TAREFA[input.task],
    modelo: data.model,
    // So o caminho sem streaming informa uso; em fluxo a OpenRouter nao manda.
    tokens: (data.usage?.prompt_tokens ?? 0) + (data.usage?.completion_tokens ?? 0),
  });
  return { text, model: data.model || pickLiaModel(getLiaSettings(), input.task), usage: data.usage ? { promptTokens: data.usage.prompt_tokens ?? 0, completionTokens: data.usage.completion_tokens ?? 0 } : undefined };
}
