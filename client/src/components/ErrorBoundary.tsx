import { AlertTriangle, RotateCcw } from "lucide-react";
import React, { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * A rede de segurança das telas.
 *
 * Antes havia uma só, em volta do app inteiro, com a mensagem em inglês do
 * template: um defeito numa aula (ou num gráfico, ou no caderno) trocava TUDO
 * por uma tela de erro — menu, sessão de hoje, os outros módulos — e a única
 * saída era recarregar e cair no mesmo defeito.
 *
 * Agora cada tela tem a sua. A que quebrou mostra o aviso no lugar dela; o menu
 * continua de pé e o aluno segue estudando por outro caminho. Trocar de tela
 * (a `tela` muda) esquece o erro: o defeito de uma não acompanha a seguinte.
 *
 * Sem `tela`, é a rede de fora, de tela cheia — só para o que escapar das de dentro.
 */

interface Props {
  children: ReactNode;
  /** Qual tela está aqui dentro. Mudou, o erro anterior é esquecido. */
  tela?: string;
}

interface State {
  error: Error | null;
  tela?: string;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null, tela: props.tela };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.tela === state.tela) return null;
    return { tela: props.tela, error: null };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Vai para o console (e, em desenvolvimento, para o arquivo de logs): é
    // por aqui que se descobre o que quebrou na máquina de outra pessoa.
    console.error(`[tela] ${this.props.tela ?? "app"} quebrou:`, error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const naCasca = this.props.tela !== undefined;

    return (
      <section className={naCasca ? "tela-erro" : "tela-erro cheia"} role="alert">
        <AlertTriangle size={naCasca ? 26 : 40} aria-hidden="true" />
        <h2>{naCasca ? "Esta tela encontrou um erro" : "O ASTRASCHOOL encontrou um erro"}</h2>
        <p>
          {naCasca
            ? "O resto do app continua funcionando: use o menu ao lado para seguir por outro caminho. "
            : ""}
          O que você estudou está guardado — nada foi apagado.
        </p>
        <div className="tela-erro-acoes">
          {naCasca && (
            <button type="button" className="nx-btn primary" onClick={() => this.setState({ error: null })}>
              Tentar de novo
            </button>
          )}
          <button type="button" className={naCasca ? "nx-btn" : "nx-btn primary"} onClick={() => window.location.reload()}>
            <RotateCcw size={13} aria-hidden="true" /> Recarregar o app
          </button>
        </div>
        <details>
          <summary>Detalhe técnico (para quem for consertar)</summary>
          <pre>{error.stack || error.message}</pre>
        </details>
      </section>
    );
  }
}

export default ErrorBoundary;
