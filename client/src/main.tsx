import { createRoot } from "react-dom/client";
import { abrirCofre } from "./lib/cofre";
import "./index.css";
import "./neutral.css";
import "./local-art.css";
import "./simple-study.css";
import "./pwa.css";
import PwaGate from "./components/PwaGate";
import { registerServiceWorker } from "./lib/pwa";

/**
 * O cofre abre ANTES da tela: no PC, os cursos voltam do arquivo se o
 * navegador vier vazio; no celular independente, volta o que estiver neste
 * aparelho (inclusive a sobra no IndexedDB). O App é importado só depois
 * porque há módulo que lê o localStorage na hora em que é carregado.
 *
 * Não há login/tRPC no client: o AstraSchool é local-first e a autenticação
 * antiga do template não pode bloquear o modo independente.
 */
void abrirCofre()
  .catch(() => undefined)
  .then(() => import("./App"))
  .then(({ default: App }) => {
    createRoot(document.getElementById("root")!).render(
      <PwaGate><App /></PwaGate>
    );
  });

registerServiceWorker();
