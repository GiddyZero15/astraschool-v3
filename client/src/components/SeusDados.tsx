import React, { useEffect, useRef, useState } from "react";
import { Download, HardDrive, History, TriangleAlert, Upload } from "lucide-react";
import {
  assinarCofre,
  estadoDoCofre,
  exportarTudo,
  gravarPendentes,
  importarTudo,
  restaurarDoServidor,
  usoDoNavegador,
} from "../lib/cofre";
import { registrarBackup, textoDoUltimoBackup, ultimoBackupEm } from "../lib/boasVindas";

/**
 * "Seus dados": onde está o que o aluno construiu e como não perder.
 *
 * Tudo o que ele faz aqui custou tempo dele e cota da LIA. Esta parte da tela
 * diz, sem jargão, onde a cópia está, deixa levar tudo num arquivo e deixa
 * voltar para um dia anterior quando alguma coisa estragar.
 */

/** "2026-11-15" → "15/11/2026"; cópia de emergência mostra também a hora e o motivo. */
export function nomeDoBackup(nome: string): string {
  const [dia, resto] = nome.split("T");
  const [ano, mes, d] = (dia ?? "").split("-");
  const data = `${d}/${mes}/${ano}`;
  if (!resto) return `${data} — como estava no começo do dia`;
  const [h, m] = resto.split("-");
  const motivo = resto.includes("encolher") ? "antes de um dado encolher muito" : "antes de uma restauração";
  return `${data} às ${h}:${m} — ${motivo}`;
}

export function SeusDados() {
  const [cofre, setCofre] = useState(estadoDoCofre);
  const [mensagem, setMensagem] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement | null>(null);
  useEffect(() => assinarCofre(setCofre), []);

  const uso = usoDoNavegador();
  const porcento = Math.min(100, Math.round((uso.usado / uso.teto) * 100));

  function baixar() {
    const backup = exportarTudo();
    const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `astraschool-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    registrarBackup();
    setMensagem({ tom: "ok", texto: `Backup baixado com ${Object.keys(backup.chaves).length} partes dos seus dados.` });
  }

  async function importar(file: File | undefined) {
    if (!file) return;
    setOcupado(true);
    setMensagem(null);
    try {
      const quantas = await importarTudo(await file.text());
      setMensagem({ tom: "ok", texto: `Backup importado (${quantas} partes). Recarregando para mostrar…` });
      window.setTimeout(() => window.location.reload(), 900);
    } catch (erro) {
      setMensagem({ tom: "erro", texto: erro instanceof Error ? erro.message : "Não consegui importar este arquivo." });
      setOcupado(false);
    }
  }

  async function restaurar(backup: string) {
    setOcupado(true);
    setMensagem(null);
    try {
      const quantas = await restaurarDoServidor(backup);
      setMensagem({ tom: "ok", texto: `Voltei ${quantas} partes para ${nomeDoBackup(backup).split(" — ")[0]}. Recarregando…` });
      window.setTimeout(() => window.location.reload(), 900);
    } catch (erro) {
      setMensagem({ tom: "erro", texto: erro instanceof Error ? erro.message : "Não consegui restaurar." });
      setOcupado(false);
    }
  }

  return (
    <section className="dados" aria-label="Seus dados">
      <header>
        <HardDrive size={18} aria-hidden="true" />
        <div>
          <h2>Seus dados</h2>
          <p>Módulos, aulas, prática, revisão, caderno e carteira.</p>
        </div>
      </header>

      {cofre.independente ? (
        <p className="dados-estado ok">
          <b>Guardados neste aparelho.</b> Cursos, Cérebro, agenda, finanças, planilha e progresso ficam neste
          navegador/app. Não há servidor nem sincronização automática: trocar de celular ou navegador não leva os
          dados sozinho. Baixe o backup para mudar de aparelho. A chave do OpenRouter nunca entra nesse arquivo.
          {cofre.restauradas > 0 && <> Nesta abertura, {cofre.restauradas} {cofre.restauradas === 1 ? "parte grande voltou" : "partes grandes voltaram"} do armazenamento interno.</>}
        </p>
      ) : cofre.ligado ? (
        <p className="dados-estado ok">
          <b>Salvos no disco.</b> Cada mudança é copiada para <code>{cofre.pasta ?? "dados/"}</code> — se o navegador
          apagar os dados ou o app abrir em outra porta, tudo volta sozinho.
          {cofre.pendentes > 0 && <> Gravando {cofre.pendentes} {cofre.pendentes === 1 ? "mudança" : "mudanças"}…</>}
          {cofre.restauradas > 0 && <> Nesta abertura, {cofre.restauradas} {cofre.restauradas === 1 ? "parte veio" : "partes vieram"} do disco.</>}
        </p>
      ) : (
        <p className="dados-estado alerta">
          <TriangleAlert size={15} aria-hidden="true" />
          <span><b>Só no navegador agora.</b> O servidor não respondeu quando a tela abriu, então a cópia em disco está parada. Recarregue a página; se continuar assim, baixe um backup abaixo.</span>
        </p>
      )}

      {cofre.navegadorCheio && (
        <p className="dados-estado alerta">
          <TriangleAlert size={15} aria-hidden="true" />
          <span><b>O armazenamento principal encheu.</b> {cofre.independente ? "O que não coube foi guardado no armazenamento interno deste aparelho; baixe um backup para ter uma cópia sua." : "Seus módulos passaram do limite dele, mas continuam inteiros no disco e o app segue funcionando."} Arquivar ou excluir módulos antigos deixa a abertura mais rápida.</span>
        </p>
      )}

      <div className="dados-uso" title="O navegador guarda cerca de 5 milhões de caracteres por endereço">
        <span>Espaço do navegador</span>
        <div><i className={porcento > 80 ? "cheio" : undefined} style={{ width: `${porcento}%` }} /></div>
        <b className="nx-mono">{porcento}%</b>
      </div>

      <p className="dados-estado">
        {ultimoBackupEm()
          ? <>Backup exportado: <b>{textoDoUltimoBackup()}</b>. O app lembra de novo depois de um tempo sem exportar.</>
          : <>Você ainda não exportou backup neste aparelho. Baixe um para não perder seus estudos ao trocar de celular.</>}
      </p>

      <div className="dados-acoes">
        <button type="button" className="nx-btn" onClick={baixar} disabled={ocupado}>
          <Download size={13} aria-hidden="true" /> Baixar backup
        </button>
        <button type="button" className="nx-btn" onClick={() => arquivo.current?.click()} disabled={ocupado}>
          <Upload size={13} aria-hidden="true" /> Importar backup
        </button>
        <input
          ref={arquivo}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => { void importar(e.target.files?.[0]); e.target.value = ""; }}
        />
        {cofre.ligado && cofre.pendentes > 0 && (
          <button type="button" className="nx-btn" onClick={() => void gravarPendentes()}>Gravar agora</button>
        )}
      </div>

      {cofre.backups.length > 0 && (
        <details className="dados-backups">
          <summary><History size={13} aria-hidden="true" /> Voltar para um dia anterior ({cofre.backups.length})</summary>
          <p>Cada linha é uma cópia guardada no disco. Antes de voltar, o estado de agora também é guardado — dá para desfazer.</p>
          <ul>
            {cofre.backups.map((backup) => (
              <li key={backup}>
                <span>{nomeDoBackup(backup)}</span>
                {confirmando === backup ? (
                  <>
                    <button type="button" className="perigo" onClick={() => void restaurar(backup)} disabled={ocupado}>Sim, voltar</button>
                    <button type="button" onClick={() => setConfirmando(null)}>Cancelar</button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmando(backup)} disabled={ocupado}>Voltar para este</button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      {mensagem && <p className={`dados-mensagem ${mensagem.tom}`} role="status">{mensagem.texto}</p>}
    </section>
  );
}
