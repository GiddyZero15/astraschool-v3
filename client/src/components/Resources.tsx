import React, { useState } from "react";
import { BookOpen, ExternalLink, Link2 } from "lucide-react";
import { groupByKind, resourcesFor } from "../lib/integrations";
import { openReader } from "../lib/readerStore";

/**
 * Atalhos para serviços externos já apontando para o assunto estudado —
 * documentação oficial, vídeo, prática, referência e comunidade.
 */
export function Resources({
  topic,
  language,
  collapsible = true,
}: {
  topic: string;
  language: string;
  collapsible?: boolean;
}) {
  const [open, setOpen] = useState(!collapsible);
  const [reading, setReading] = useState<{ url: string; title: string } | null>(null);
  const groups = groupByKind(resourcesFor(topic, language));

  return (
    <div className="resources">
      <button className="resources-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <Link2 size={15} />
        <b>Estudar em outros lugares</b>
        <span>{open ? "ocultar" : `${groups.reduce((n, g) => n + g.links.length, 0)} atalhos`}</span>
      </button>

      {open && (
        <>
          <p className="resources-hint">
            Todos já apontam para <b>{topic || "o assunto"}</b> em <b>{language}</b>. Abrem em outra aba.
          </p>
          {groups.map((group) => (
            <div className="resources-group" key={group.kind}>
              <span className={`resources-kind kind-${group.kind}`}>{group.label}</span>
              <div className="resources-links">
                {group.links.map((link) => (
                  <span className="resource-link" key={link.id}>
                    {/* abre dentro do app: a LIA estrutura o conteúdo antes */}
                    <button onClick={() => openReader(link.url, link.name)} title={link.description}>
                      <BookOpen size={12} /> {link.name}
                    </button>
                    <a href={link.url} target="_blank" rel="noopener noreferrer" title="Abrir no navegador" aria-label={`Abrir ${link.name} no navegador`}>
                      <ExternalLink size={11} />
                    </a>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </>
      )}

    </div>
  );
}
