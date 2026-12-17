import React, { useEffect, useState } from "react";
import { ExternalLink, FileText, Globe, Loader2, Save, Sparkles, X } from "lucide-react";
import { RichText } from "./RichText";
import { streamWithLia } from "../lib/liaRuntime";
import { learnerContext } from "../lib/learner";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { lerPagina, paginaDeTextoColado, type PaginaLida } from "../lib/readerRuntime";
import { MODO_INDEPENDENTE } from "../lib/runtimeMode";

type Source = PaginaLida;

/**
 * Navegador interno.
 *
 * Ao abrir um link, o PC lê pelo servidor e o celular independente tenta
 * direto. Quando o site bloqueia, colar o texto mantém o estudo andando.
 */
export function LinkReader({
  url,
  title,
  onClose,
  onSaveToNotebook,
}: {
  url: string;
  title?: string;
  onClose: () => void;
  onSaveToNotebook?: (entry: { title: string; body: string; tags: string[] }) => void;
}) {
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"estudo" | "pagina" | "texto">("estudo");
  const [blocked, setBlocked] = useState(false);
  const [textoColado, setTextoColado] = useState("");

  const jobKey = `leitura:${url}`;
  const job = useJob(jobKey);

  useEffect(() => {
    let alive = true;
    void (async () => {
      setError(null);
      setSource(null);
      try {
        const data = await lerPagina(url);
        if (!alive) return;
        setSource(data);
        summarize(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Não consegui abrir esta página.");
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  function usarTextoColado() {
    try {
      const data = paginaDeTextoColado(url, title || "Texto colado", textoColado);
      setError(null);
      setSource(data);
      summarize(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não consegui usar esse texto.");
    }
  }

  function summarize(from: Source) {
    void startJob(`leitura:${from.url}`, `Resumindo ${from.title || "página"}`, async (onDelta) => {
      const result = await streamWithLia({
        task: "reasoning",
        messages: [
          {
            role: "system",
            content: `Você é a LIA. Transforme a página recebida em MATERIAL DE ESTUDO estruturado: direto, sem enrolação, explicando com suas palavras em vez de copiar. Português do Brasil.\n\n${learnerContext()}`,
          },
          {
            role: "user",
            content: `Página "${from.title}" (${from.url}):\n\n"""\n${from.text.slice(0, 10000)}\n"""\n\nTransforme isto em material de estudo. Responda EXATAMENTE nesta estrutura:\n## Em uma frase\nO que esta página é.\n## Mapa do conteúdo\nLista com as partes principais, na ordem, cada uma com uma linha explicando.\n## Conceitos que você precisa entender\nOs 3 a 5 conceitos centrais, cada um explicado com SUAS palavras (não copie o texto).\n## Na prática\nComo isso aparece em código ou no trabalho real. Use exemplo curto se ajudar.\n## Erros comuns\nO que costuma dar errado com este assunto.\n## Teste você mesmo\n3 perguntas sobre o conteúdo.\n## Vale ler o original?\nUma frase: compensa ou não, e por quê.`,
          },
        ],
        onDelta,
      });
      return result.text;
    });
  }

  const summary = job?.status === "erro" ? `⚠ ${job.error ?? ""}` : job?.text ?? "";

  return (
    <div className="reader-backdrop" role="dialog" aria-modal="true" aria-label="Leitor de página">
      <section className="reader">
        <header className="reader-head">
          <div>
            <span><FileText size={13} /> LEITURA</span>
            <b>{source?.title || title || "Carregando página…"}</b>
            <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>
          </div>
          <button onClick={onClose} aria-label="Fechar leitor"><X size={18} /></button>
        </header>

        <div className="reader-body">
          {error && (
            <div className="reader-colado">
              <p className="course-error">{error}</p>
              {MODO_INDEPENDENTE && (
                <>
                  <label htmlFor="reader-texto-colado">Cole o texto da página</label>
                  <textarea
                    id="reader-texto-colado"
                    value={textoColado}
                    onChange={(event) => setTextoColado(event.target.value)}
                    placeholder="Abra o original, copie o trecho principal e cole aqui."
                    rows={6}
                  />
                  <button type="button" onClick={usarTextoColado} disabled={textoColado.trim().length < 40}>
                    Estudar texto colado
                  </button>
                </>
              )}
            </div>
          )}

          {!error && !source && (
            <p className="reader-loading"><Loader2 size={16} className="spin" /> abrindo a página…</p>
          )}

          {source && (
            <>
              {tab === "estudo" && (
                <div className="reader-summary">
                  <div className="reader-summary-head">
                    <Sparkles size={14} />
                    <b>Material de estudo desta página</b>
                    {job?.status === "rodando" && <span className="reader-writing">escrevendo…</span>}
                  </div>
                  {summary ? (
                    <RichText text={summary} />
                  ) : (
                    <p className="reader-loading"><Loader2 size={14} className="spin" /> a LIA está montando…</p>
                  )}
                </div>
              )}

              {tab === "pagina" && (
                <div className="reader-frame">
                  {blocked || source.embeddable === false ? (
                    <div className="reader-blocked">
                      <Globe size={22} />
                      <b>Este site não permite ser exibido dentro de outro app</b>
                      <p>
                        É uma proteção do próprio site (muitos grandes fazem isso). Você pode ler o material
                        de estudo aqui, ver o texto extraído, ou abrir a página no navegador.
                      </p>
                      <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Abrir no navegador</a>
                    </div>
                  ) : (
                    <>
                      <iframe
                        src={url}
                        title={source.title || "Página"}
                        sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                        referrerPolicy="no-referrer"
                        onLoad={(event) => {
                          // se o site bloquear, o quadro carrega vazio
                          try {
                            const frame = event.currentTarget;
                            const doc = frame.contentDocument;
                            if (doc && doc.body && doc.body.childElementCount === 0) setBlocked(true);
                          } catch {
                            // origem diferente: sinal de que carregou de verdade
                          }
                        }}
                      />
                      <small>Se a página não aparecer em alguns segundos, o site bloqueou a exibição — use as outras abas.</small>
                    </>
                  )}
                </div>
              )}

              {tab === "texto" && (
                <div className="reader-full">
                  {source.text.split("\n").map((line, index) => (
                    <p key={index}>{line}</p>
                  ))}
                </div>
              )}

              <div className="reader-tabs">
                <button className={tab === "estudo" ? "active" : ""} onClick={() => setTab("estudo")}>
                  <Sparkles size={13} /> Material de estudo
                </button>
                <button
                  className={tab === "pagina" ? "active" : ""}
                  onClick={() => setTab("pagina")}
                  title={source.embeddable === false ? "Este site não permite exibição dentro de outro app" : "Ver a página como ela é"}
                >
                  <Globe size={13} /> Página original
                  {source.embeddable === false && <i className="tab-warn">bloqueada</i>}
                </button>
                <button className={tab === "texto" ? "active" : ""} onClick={() => setTab("texto")}>
                  <FileText size={13} /> Texto extraído
                </button>
              </div>

              <div className="reader-actions">
                {onSaveToNotebook && summary && job?.status === "pronto" && (
                  <button
                    onClick={() =>
                      onSaveToNotebook({
                        title: source.title || "Leitura",
                        body: `${summary}\n\nFonte: ${source.url}`,
                        tags: ["leitura", "resumo"],
                      })
                    }
                  >
                    <Save size={14} /> Guardar no caderno
                  </button>
                )}
                <a className="reader-open" href={url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={14} /> Abrir no navegador
                </a>
              </div>

            </>
          )}
        </div>
      </section>
    </div>
  );
}
