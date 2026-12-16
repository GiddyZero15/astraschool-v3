import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Express, Request, Response } from "express";
import { raciocinioPara } from "../shared/liaMotores";
import { filaViva, raciocinioObrigatorio } from "./motoresCatalogo";
import { pareceJson } from "../shared/jsonRepair";

type LiaMessage = { role: "system" | "user" | "assistant"; content: string };
type LiaRequest = {
  messages?: LiaMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: unknown;
  stream?: boolean;
};

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const KEY_NAMES = ["OPENROUTER_API_KEY", "OPENROUTER_API_KEY_2", "NEXT_PUBLIC_OPENROUTER_API_KEY", "NEXT_PUBLIC_OPENROUTER_API_KEY_2"] as const;

export function parseLocalEnv(source: string): NodeJS.ProcessEnv {
  return source.split(/\r?\n/).reduce<NodeJS.ProcessEnv>((env, line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) return env;
    const [, key, rawValue] = match;
    env[key] = rawValue.replace(/^(["'])(.*)\1$/, "$2");
    return env;
  }, {});
}

/**
 * O V3 é autossuficiente: as chaves vêm do próprio .env.local (carregado por
 * dotenv). Só lê um arquivo extra quando ASTRASCHOOL_ENV_PATH aponta para ele
 * — nunca busca em pastas vizinhas, para não depender de outra instalação.
 */
function readExtraEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const sourcePath = env.ASTRASCHOOL_ENV_PATH;
  if (!sourcePath) return {};
  try { return parseLocalEnv(readFileSync(resolve(sourcePath), "utf8")); } catch { return {}; }
}

export function getOpenRouterKeys(env: NodeJS.ProcessEnv = process.env, inheritedEnv: NodeJS.ProcessEnv = readExtraEnv(env)): string[] {
  return Array.from(new Set(KEY_NAMES.flatMap((name) => [env[name], inheritedEnv[name]]).filter((value): value is string => Boolean(value?.trim()))));
}

/**
 * Tamanho máximo de cada mensagem. Era 18 mil caracteres, pensado para
 * conversa; com "Meu código" a LIA lê arquivos do aluno, e um arquivo médio
 * passa disso. Os motores atuais têm contexto de 256 mil tokens ou mais.
 */
const MAX_CARACTERES_POR_MENSAGEM = 60_000;

function isValidRequest(value: unknown): value is LiaRequest & { messages: LiaMessage[] } {
  if (!value || typeof value !== "object") return false;
  const request = value as LiaRequest;
  return Array.isArray(request.messages) && request.messages.length > 0 && request.messages.length <= 32 && request.messages.every((message) =>
    message && ["system", "user", "assistant"].includes(message.role) && typeof message.content === "string" && message.content.length <= MAX_CARACTERES_POR_MENSAGEM,
  );
}

/**
 * De quem é a culpa quando uma tentativa falha — é isso que decide o próximo passo.
 *
 * - "motor": o modelo saiu do ar (404), está congestionado no provedor (429
 *   "upstream"), não aceita o pedido, devolveu vazio ou fora do formato. Outra
 *   chave falaria com o mesmo motor quebrado: a saída é o próximo motor.
 * - "chave": chave inválida ou desativada. A outra chave pode resolver.
 * - "cota": o limite gratuito do OpenRouter é da CONTA, não do modelo. Trocar
 *   de motor não adianta nada — só gastaria tempo para receber o mesmo 429.
 *   Antes o proxy tratava todo 429 igual e ia tentando tudo até o fim.
 */
export type Falha = "motor" | "chave" | "cota";

export function classificarFalha(status: number, mensagem = ""): Falha {
  const texto = mensagem.toLowerCase();
  if (status === 429) return texto.includes("upstream") ? "motor" : "cota";
  if (status === 401) return "chave";
  if (status === 403 && /\bkey\b|chave/.test(texto)) return "chave";
  return "motor";
}

/**
 * Lê o erro que o OpenRouter manda no corpo.
 *
 * Medido: um motor congestionado responde HTTP **200** com `{"error":{...}}`
 * no corpo. Como o status era 200, o proxy repassava isso como sucesso, o
 * navegador procurava o texto da resposta, não achava, e o aluno lia "a LIA não
 * retornou conteúdo" — sem a reserva sequer ser tentada.
 */
export function lerErroDoCorpo(corpo: string): { status: number; mensagem: string } | null {
  try {
    const dados = JSON.parse(corpo) as { error?: { message?: unknown; code?: unknown; metadata?: { raw?: unknown } } };
    if (!dados || typeof dados !== "object" || !dados.error) return null;
    const bruto = typeof dados.error.metadata?.raw === "string" ? dados.error.metadata.raw : "";
    const mensagem = `${typeof dados.error.message === "string" ? dados.error.message : ""} ${bruto}`.trim();
    return { status: Number(dados.error.code) || 502, mensagem };
  } catch {
    return null;
  }
}

function humanApiError(status: number, falha?: Falha, mensagem = "") {
  if (falha === "cota") {
    return /per-min/i.test(mensagem)
      ? "Muitos pedidos à LIA em sequência. Espere um minuto e tente de novo."
      : "Acabou a cota gratuita de hoje da LIA (50 pedidos por conta no OpenRouter). Ela volta às 21h, horário de Brasília.";
  }
  if (falha === "chave" || status === 401 || status === 403) return "A LIA não está disponível nesta instalação. Verifique a configuração local e tente novamente.";
  if (status === 504) return "A LIA está sobrecarregada e demorou demais para responder. Tente de novo em instantes — ou escolha outro motor em Motor da LIA.";
  return "A LIA não conseguiu responder agora. Continue com o material salvo e tente novamente em alguns instantes.";
}

/**
 * Quanto tempo esperar o OpenRouter, por tentativa.
 *
 * Antes NÃO havia limite nenhum: quando o modelo gratuito empacava, a conexão
 * ficava pendurada até o navegador desistir sozinho, e o aluno via o erro cru
 * "Failed to fetch" depois de minutos olhando a tela girar. Um teto explícito
 * transforma isso numa mensagem clara e ainda deixa a reserva tentar.
 *
 * Escrever uma aula inteira é a chamada mais pesada (12000 tokens), por isso o
 * teto é generoso — mas existe.
 */
const TEMPO_LIMITE_MS = 90_000;

export type ResultadoLia =
  | { tipo: "completo"; motor: string; corpo: string }
  | { tipo: "fluxo"; motor: string; inicio: Uint8Array[]; leitor: ReadableStreamDefaultReader<Uint8Array> }
  | { tipo: "falha"; status: number; falha?: Falha; mensagem: string }
  | { tipo: "cancelado" };

type Pedido = LiaRequest & { messages: LiaMessage[] };

/**
 * Espia o começo de uma resposta em fluxo até o primeiro evento de dados.
 *
 * O erro de motor congestionado também chega em fluxo, como primeiro evento.
 * Olhar só esse primeiro evento antes de abrir a resposta para o aluno deixa
 * trocar de motor sem que a tela perceba — depois disso, o texto segue direto.
 */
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

/** Uma resposta completa que veio 200 mas não serve: com erro, vazia ou fora do formato. */
function defeitoDaResposta(corpo: string, aceitar?: (conteudo: string) => boolean): { status: number; mensagem: string } | null {
  const erro = lerErroDoCorpo(corpo);
  if (erro) return erro;
  let conteudo = "";
  try {
    const dados = JSON.parse(corpo) as { choices?: Array<{ message?: { content?: unknown } }> };
    conteudo = typeof dados.choices?.[0]?.message?.content === "string" ? dados.choices[0].message.content : "";
  } catch {
    return { status: 502, mensagem: "resposta ilegível" };
  }
  // Motor de raciocínio pode gastar o orçamento inteiro pensando e não escrever nada.
  if (!conteudo.trim()) return { status: 502, mensagem: "resposta sem conteúdo" };
  if (aceitar && !aceitar(conteudo)) return { status: 502, mensagem: "resposta fora do formato pedido" };
  return null;
}

/**
 * Fala com o OpenRouter percorrendo a fila de motores e as chaves.
 *
 * Trocar de CHAVE não resolve motor quebrado — as duas chaves falariam com o
 * mesmo modelo e o resultado era esperar o dobro para receber o mesmo erro.
 * Por isso a ordem é: falha de motor → próximo motor; falha de chave → próxima
 * chave (que deixa de ser usada nos motores seguintes); cota esgotada → para.
 *
 * Separado da rota para o Atlas usar a mesma fila e para dar para testar sem
 * rede: `buscar` é o `fetch`.
 */
export async function falarComOpenRouter(opcoes: {
  pedido: Pedido;
  chaves: string[];
  motores: string[];
  referer: string;
  sinal?: AbortSignal;
  /** Para pedidos sem fluxo: recusa a resposta e chama a reserva quando devolve falso. */
  aceitar?: (conteudo: string) => boolean;
  /** Motores que não deixam desligar o raciocínio (o catálogo vivo sabe quais). */
  raciocinioObrigatorio?: (motor: string) => boolean;
  buscar?: typeof fetch;
  prazoMs?: number;
  rotulo?: string;
}): Promise<ResultadoLia> {
  const { pedido, motores, referer, sinal, aceitar, raciocinioObrigatorio, buscar = fetch, prazoMs = TEMPO_LIMITE_MS, rotulo = "lia" } = opcoes;
  const chaves = [...opcoes.chaves];
  let ultima: ResultadoLia = { tipo: "falha", status: 502, mensagem: "" };

  for (const motor of motores) {
    for (const chave of [...chaves]) {
      // Um prazo por tentativa, que só desliga quando a resposta está decidida:
      // sem fluxo, só depois do corpo inteiro — os cabeçalhos podem chegar na
      // hora e o corpo minutos depois; em fluxo, depois do primeiro evento.
      const prazo = new AbortController();
      const relogio = setTimeout(() => prazo.abort(), prazoMs);
      const raciocinio = raciocinioPara(motor, Boolean(pedido.responseFormat), raciocinioObrigatorio?.(motor));
      try {
        const resposta = await buscar(OPENROUTER_URL, {
          method: "POST",
          signal: sinal ? AbortSignal.any([sinal, prazo.signal]) : prazo.signal,
          headers: {
            Authorization: `Bearer ${chave}`,
            "Content-Type": "application/json",
            "HTTP-Referer": referer,
            "X-Title": "ASTRASCHOOL",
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
              leitor.cancel().catch(() => undefined);
            } else {
              if (motor !== motores[0]) console.warn(`[${rotulo}] ${motores[0]} falhou; respondido pelo motor de reserva ${motor}`);
              return { tipo: "fluxo", motor, inicio: espiado.inicio, leitor };
            }
          }
        } else {
          const corpo = await resposta.text();
          defeito = defeitoDaResposta(corpo, aceitar);
          if (!defeito) {
            if (motor !== motores[0]) console.warn(`[${rotulo}] ${motores[0]} falhou; respondido pelo motor de reserva ${motor}`);
            return { tipo: "completo", motor, corpo };
          }
        }

        const falha = classificarFalha(defeito.status, defeito.mensagem);
        // Sem estes avisos não havia rastro nenhum de por que a LIA falhou.
        console.warn(`[${rotulo}] ${motor} falhou (${defeito.status}, ${falha}): ${defeito.mensagem.slice(0, 160)}`);
        ultima = { tipo: "falha", status: defeito.status, falha, mensagem: defeito.mensagem };
        if (falha === "motor") break;
        // Chave ruim ou sem cota não serve para o próximo motor também.
        chaves.splice(chaves.indexOf(chave), 1);
      } catch (error) {
        if (sinal?.aborted) {
          console.warn(`[${rotulo}] aluno saiu da página; chamada cancelada`);
          return { tipo: "cancelado" };
        }
        const expirou = prazo.signal.aborted;
        console.warn(`[${rotulo}] ${expirou ? `${motor} não respondeu em ${prazoMs / 1000}s` : `falha ao falar com ${motor}: ${error instanceof Error ? error.message : String(error)}`}`);
        ultima = { tipo: "falha", status: expirou ? 504 : 502, falha: "motor", mensagem: expirou ? "tempo esgotado" : "rede" };
        // Lentidão é do motor, não da chave: vai direto para o próximo motor
        // em vez de esperar o mesmo tempo de novo com a chave seguinte.
        break;
      } finally {
        // Em fluxo entregue, o texto continua chegando: o relógio já cumpriu o
        // papel e cortaria uma aula no meio da escrita.
        clearTimeout(relogio);
      }
    }
    if (!chaves.length) break;
  }
  return ultima;
}

function respondError(res: Response, status: number, message: string) {
  return res.status(status).json({ error: message });
}

export function registerLiaProxy(app: Express) {
  app.post("/api/lia", async (req: Request, res: Response) => {
    if (!isValidRequest(req.body)) return respondError(res, 400, "Não foi possível preparar sua solicitação para a LIA.");
    const chaves = getOpenRouterKeys();
    if (!chaves.length) return respondError(res, 503, "A LIA não está disponível nesta instalação. Verifique a configuração local e tente novamente.");

    const pedido = req.body;
    const precisaJson = Boolean(pedido.responseFormat);
    // Cancelar a chamada quando o aluno sai da página está certo. O que não
    // pode é a rejeição causada pelo abort subir sem dono: ela chega como
    // unhandledRejection e o Node derruba o SERVIDOR INTEIRO — bastava
    // recarregar a página no meio de uma resposta da LIA para o app morrer.
    const alunoSaiu = new AbortController();
    res.on("close", () => { if (!res.writableEnded) alunoSaiu.abort(); });

    const resultado = await falarComOpenRouter({
      pedido,
      chaves,
      // Conferida contra o catálogo vivo: motor que saiu do ar nem é tentado.
      motores: filaViva(pedido.model, precisaJson),
      referer: `${req.protocol}://${req.get("host") ?? "localhost"}`,
      sinal: alunoSaiu.signal,
      aceitar: precisaJson ? pareceJson : undefined,
      raciocinioObrigatorio,
    });

    if (resultado.tipo === "cancelado") return;
    if (resultado.tipo === "falha") {
      const status = resultado.falha === "cota" ? 429 : resultado.status >= 400 ? resultado.status : 502;
      return respondError(res, status, humanApiError(status, resultado.falha, resultado.mensagem));
    }
    if (resultado.tipo === "completo") {
      if (!res.writableEnded) res.status(200).type("application/json").send(resultado.corpo);
      return;
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();
    const { leitor } = resultado;
    try {
      for (const pedaco of resultado.inicio) res.write(Buffer.from(pedaco));
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
    } catch {
      if (!res.writableEnded) res.write(`data: ${JSON.stringify({ error: "stream_interrupted" })}\n\n`);
    } finally {
      leitor.releaseLock();
      if (!res.writableEnded) res.end();
    }
  });
}
