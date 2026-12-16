import { registrarChamada } from "./liaTelemetry";
import { MOTOR_ESTRUTURADO, MOTOR_POR_TAREFA, entregaJson, motorVivo, type TarefaLia } from "@shared/liaMotores";

/** Nome legivel de cada tarefa, para a barra de status dizer o que aconteceu. */
const ROTULO_DA_TAREFA: Record<LiaTask, string> = {
  chat: "conversa",
  code: "análise de código",
  reasoning: "raciocínio",
  plan: "aula escrita",
  summary: "resumo",
};

export type LIASettings = {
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
export function getLiaSettings(): LIASettings {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(V1_SETTINGS_KEY) ?? "{}") as LIASettings;
    return parsed ?? {};
  } catch {
    return {};
  }
}

export function saveLiaSettings(next: Partial<LIASettings>): LIASettings {
  const merged = { ...getLiaSettings(), ...next, roles: { ...getLiaSettings().roles, ...next.roles } };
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

/**
 * Toda conversa com o servidor passa por aqui.
 *
 * O `fetch` do navegador falha com "Failed to fetch" — texto cru, em inglês —
 * e essa frase ia parar direto na tela do aluno. Acontece quando a janela do
 * atalho foi fechada ou quando a chamada ficou pendurada até a conexão morrer.
 * Nenhum aluno consegue agir a partir de "Failed to fetch"; a partir de "a
 * janela preta ainda está aberta?", sim.
 */
async function chamarLia(corpo: unknown, signal?: AbortSignal): Promise<Response> {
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
  const result = await completeWithLia({ task: input.task, messages: input.messages, maxTokens: input.maxTokens, responseFormat: input.responseFormat, signal: input.signal });
  input.onDelta(result.text);
  return { text: result.text, model: result.model };
}

export async function completeWithLia(input: { task: LiaTask; messages: LiaMessage[]; temperature?: number; maxTokens?: number; responseFormat?: unknown; model?: string; signal?: AbortSignal }) {
  const comecou = Date.now();
  const response = await chamarLia({
    model: input.model || pickLiaModel(getLiaSettings(), input.task),
    messages: input.messages,
    temperature: input.temperature,
    maxTokens: input.maxTokens,
    responseFormat: input.responseFormat,
    stream: false,
  }, input.signal);
  if (!response.ok) throw await erroDoServidor(response, "A LIA não conseguiu preparar a aula agora.");
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }>; model?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("A LIA não retornou conteúdo.");
  registrarChamada({
    ms: Date.now() - comecou,
    rotulo: ROTULO_DA_TAREFA[input.task],
    modelo: data.model,
    // So o caminho sem streaming informa uso; em fluxo a OpenRouter nao manda.
    tokens: (data.usage?.prompt_tokens ?? 0) + (data.usage?.completion_tokens ?? 0),
  });
  return { text, model: data.model || pickLiaModel(getLiaSettings(), input.task), usage: data.usage ? { promptTokens: data.usage.prompt_tokens ?? 0, completionTokens: data.usage.completion_tokens ?? 0 } : undefined };
}
