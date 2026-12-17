import React, { useState } from "react";
import { Link2, Loader2, Save } from "lucide-react";
import { RichText } from "./RichText";
import { streamWithLia } from "../lib/liaRuntime";
import { learnerContext } from "../lib/learner";
import { startJob } from "../lib/backgroundJobs";
import { useJob } from "../lib/useJob";
import { lerPagina, paginaDeTextoColado, type PaginaLida } from "../lib/readerRuntime";
import { MODO_INDEPENDENTE } from "../lib/runtimeMode";

type Source = PaginaLida;

/**
 * Cole um link: no PC o servidor lê a página; no celular independente, a
 * leitura tenta direto e, quando o site bloqueia, o texto colado resolve.
 */
export function LinkStudy({ onSaveToNotebook }: { onSaveToNotebook: (entry: { title: string; body: string; tags: string[] }) => void }) {
  const [url, setUrl] = useState("");
  const [textoColado, setTextoColado] = useState("");
  const [source, setSource] = useState<Source | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const jobKey = source ? `link:${source.url}` : "link:vazio";
  const job = useJob(jobKey);
  const study = job?.status === "erro" ? `⚠ ${job.error ?? ""}` : job?.text ?? "";

  async function read() {
    const target = url.trim();
    if (!target || loading) return;
    setError(null);
    setLoading(true);
    setSource(null);
    try {
      const data = await lerPagina(target);
      setSource(data);
      summarize(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não consegui abrir esse link.");
    } finally {
      setLoading(false);
    }
  }

  function estudarTextoColado() {
    setError(null);
    try {
      const data = paginaDeTextoColado(url, "Texto colado", textoColado);
      setSource(data);
      summarize(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não consegui usar esse texto.");
    }
  }

  function summarize(from: Source) {
    void startJob(`link:${from.url}`, `Estudando: ${from.title || from.url}`, async (onDelta) => {
      const result = await streamWithLia({
        task: "reasoning",
        messages: [
          {
            role: "system",
            content: `Você é a LIA, mentora de engenharia de software. Transforme o material recebido em conteúdo de estudo — não copie o texto, explique com suas palavras. Escreva em português do Brasil.\n\n${learnerContext()}`,
          },
          {
            role: "user",
            content: `Conteúdo de "${from.title}" (${from.url}):\n\n"""\n${from.text}\n"""\n\nMonte a partir disso:\n## Resumo\nO essencial em 3 a 5 linhas.\n## Conceitos-chave\nOs pontos importantes, explicados com suas palavras.\n## Como isso se aplica\nOnde eu usaria isso na prática.\n## Para verificar se entendi\n3 perguntas.\nCite a fonte ao final como link.`,
          },
        ],
        onDelta,
      });
      return result.text;
    });
  }

  return (
    <div className="linkstudy">
      <div className="today-head">
        <Link2 size={16} />
        <b>Aprender a partir de um link</b>
      </div>
      <p className="today-empty">
        {MODO_INDEPENDENTE
          ? "Cole o endereço de um artigo ou documentação. Se o site não deixar o celular ler direto, cole o texto abaixo — a LIA estuda do mesmo jeito, com a fonte citada."
          : "Cole o endereço de um artigo ou documentação: eu leio a página e transformo em material de estudo, com a fonte sempre citada."}
      </p>

      <div className="linkstudy-form">
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") void read(); }}
          placeholder="https://developer.mozilla.org/pt-BR/docs/Web/HTTP"
          aria-label="Endereço da página"
          disabled={loading}
        />
        <button onClick={() => void read()} disabled={loading || !url.trim()}>
          {loading ? <Loader2 size={15} className="spin" /> : <Link2 size={15} />} Ler página
        </button>
      </div>

      {MODO_INDEPENDENTE && (
        <div className="linkstudy-colado">
          <label htmlFor="linkstudy-texto">Ou cole o texto da página</label>
          <textarea
            id="linkstudy-texto"
            value={textoColado}
            onChange={(event) => setTextoColado(event.target.value)}
            placeholder="Abra a página no navegador, copie o trecho principal e cole aqui."
            rows={5}
          />
          <button type="button" onClick={estudarTextoColado} disabled={textoColado.trim().length < 40}>
            Estudar texto colado
          </button>
        </div>
      )}

      {error && <p className="course-error">{error}</p>}

      {source && (
        <div className="linkstudy-source">
          <b>{source.title || "Página sem título"}</b>
          <a href={source.url} target="_blank" rel="noopener noreferrer">{source.url}</a>
          <small>{source.chars.toLocaleString("pt-BR")} caracteres lidos</small>
        </div>
      )}

      {(study || job?.status === "rodando") && (
        <div className="linkstudy-result">
          {study ? <RichText text={study} /> : <p className="course-empty"><Loader2 size={14} className="spin" /> a LIA está estudando a página…</p>}
          {study && job?.status === "pronto" && source && (
            <button
              className="pill-save"
              onClick={() => onSaveToNotebook({ title: source.title || "Estudo de link", body: `${study}\n\nFonte: ${source.url}`, tags: ["link", "resumo"] })}
            >
              <Save size={14} /> Guardar no caderno
            </button>
          )}
        </div>
      )}
    </div>
  );
}
