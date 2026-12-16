import React from "react";
import { ArrowRight, RefreshCw, TriangleAlert } from "lucide-react";
import type { CatalogoDeMotores as Catalogo, MotorDoCatalogo, SaudeDoMotor } from "@shared/liaMotores";
import { contextoCurto, dataCurta, idadeDaLista } from "../lib/motoresCatalogo";

/**
 * Os motores gratuitos do OpenRouter, como estão AGORA.
 *
 * Motor gratuito some sem aviso — em uma semana saíram três. Esta lista vem do
 * próprio OpenRouter, com a disponibilidade medida nos últimos 30 minutos, e o
 * botão "Atualizar" pede a consulta na hora. A LIA já usa a lista sozinha para
 * escolher reservas; mostrar aqui é para o aluno ver o porquê.
 */

const ROTULO_DA_SAUDE: Record<SaudeDoMotor, string> = {
  "no-ar": "no ar",
  instavel: "instável",
  fora: "fora do ar",
  desconhecida: "sem medição",
};

export function SaudeDoMotorPonto({ saude }: { saude: SaudeDoMotor }) {
  return <i className={`motor-saude s-${saude}`} title={ROTULO_DA_SAUDE[saude]} aria-label={ROTULO_DA_SAUDE[saude]} />;
}

/** A barra de cima: de quando é a lista e o botão de atualizar. */
export function CabecalhoDoCatalogo({ catalogo, carregando, erro, onAtualizar }: { catalogo: Catalogo | null; carregando: boolean; erro: string | null; onAtualizar: () => void }) {
  const noAr = catalogo?.motores.filter((m) => m.saude === "no-ar").length ?? 0;
  return (
    <div className="motores-cabecalho">
      <span>
        {catalogo
          ? <>Lista ao vivo do OpenRouter · <b>{noAr}</b> de {catalogo.motores.length} gratuitos no ar · atualizada {idadeDaLista(catalogo.atualizadoEm)}</>
          : carregando ? "Buscando os motores gratuitos no OpenRouter…" : "Lista de motores ainda não carregada."}
      </span>
      <button type="button" onClick={onAtualizar} disabled={carregando} title="Consultar o OpenRouter agora">
        <RefreshCw size={13} className={carregando ? "spin" : undefined} /> {carregando ? "Atualizando" : "Atualizar lista"}
      </button>
      {erro && <p className="motores-erro"><TriangleAlert size={13} /> {erro}</p>}
    </div>
  );
}

/** Uma linha de motor: saúde, nome, o que ele sabe fazer e quando sai do ar. */
export function DetalhesDoMotor({ motor }: { motor: MotorDoCatalogo }) {
  return (
    <span className="motor-detalhes">
      <SaudeDoMotorPonto saude={motor.saude} />
      <span>{ROTULO_DA_SAUDE[motor.saude]}{motor.uptime !== null ? ` · ${motor.uptime}%` : ""}</span>
      {motor.json && <em>JSON</em>}
      <span>{contextoCurto(motor.contexto)} de contexto</span>
      {motor.expiraEm && <strong>sai do grátis em {dataCurta(motor.expiraEm)}</strong>}
    </span>
  );
}

/** A ordem em que a LIA tentaria os motores agora. */
export function FilaDeMotores({ catalogo, tipo, nomes }: { catalogo: Catalogo; tipo: "json" | "texto"; nomes?: Map<string, string> }) {
  const porId = new Map(catalogo.motores.map((m) => [m.id, m]));
  const fila = catalogo.filas[tipo];
  if (!fila.length) return <span className="motores-fila vazia">Nenhum motor gratuito disponível agora.</span>;
  return (
    <span className="motores-fila">
      {fila.map((id, i) => {
        const motor = porId.get(id);
        const nome = nomes?.get(id) ?? motor?.papel ?? motor?.nome ?? id.replace(/:free$/, "");
        return (
          <React.Fragment key={id}>
            {i > 0 && <ArrowRight size={11} aria-hidden="true" />}
            <span title={id}>{motor && <SaudeDoMotorPonto saude={motor.saude} />} {nome}</span>
          </React.Fragment>
        );
      })}
    </span>
  );
}

/**
 * Versão compacta para o Atlas e para o Construtor de projeto: só a fila de
 * JSON (é o que os dois usam) e o botão. O Atlas era onde o motor morto mais
 * aparecia: "a LIA está sobrecarregada".
 */
export function MotoresDoAtlas({ catalogo, carregando, erro, onAtualizar, rotulo = "MOTORES DO ATLAS AGORA" }: { catalogo: Catalogo | null; carregando: boolean; erro: string | null; onAtualizar: () => void; rotulo?: string }) {
  return (
    <div className="motores-atlas">
      <span className="motores-atlas-rotulo">{rotulo}</span>
      {catalogo ? <FilaDeMotores catalogo={catalogo} tipo="json" /> : <span className="motores-fila vazia">{carregando ? "consultando o OpenRouter…" : "lista não carregada"}</span>}
      <button type="button" onClick={onAtualizar} disabled={carregando} title="Consultar o OpenRouter agora">
        <RefreshCw size={12} className={carregando ? "spin" : undefined} /> Atualizar
      </button>
      {erro && <small className="motores-erro"><TriangleAlert size={12} /> {erro}</small>}
    </div>
  );
}
