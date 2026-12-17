/**
 * A versão atual e o resumo do changelog, para a aba do criador.
 * O texto completo vive no CHANGELOG.md do repositório; aqui fica o resumo
 * que a tela mostra, em português e inglês, atualizado a cada versão.
 */

export const VERSAO_ATUAL = "3.5.1";

export const CRIADOR = {
  nome: "GiddyZero15 — Igor Lima Oliveira",
  papelPt: "Desenvolvedor solo",
  papelEn: "Solo developer",
  repositorio: "https://github.com/GiddyZero15/astraschool-v3",
  instalacao: "https://giddyzero15.github.io/astraschool-v3/baixar.html",
  app: "https://giddyzero15.github.io/astraschool-v3/",
  releases: "https://github.com/GiddyZero15/astraschool-v3/releases",
} as const;

export const NOVIDADES_DA_VERSAO: { pt: string[]; en: string[] } = {
  pt: [
    "Correção: sair da página não para mais a IA. O chat da LIA, o GDZ, o Atlas, o Construtor de projeto, o plano adaptativo e o pedido à LIA na planilha (carteira e finanças) agora rodam em segundo plano, como as aulas já rodavam: trocar de aba no meio não perde a resposta, a criação, o módulo, o projeto, o plano nem as células — ao voltar, a tela mostra o andamento, o resultado pronto ou o erro.",
    "Clicar de novo enquanto a IA trabalha não duplica a chamada nem gasta cota em dobro, e o botão de cancelar a geração do GDZ continua funcionando mesmo para quem saiu e voltou no meio.",
    "O resultado é guardado dentro do próprio trabalho, fora da tela: a resposta entra na conversa, a criação entra na biblioteca, o módulo e o projeto entram nas suas listas, o plano é entregue e as células são aplicadas na grade guardada — mesmo com a página fechada na hora em que a IA termina.",
    "Honestidade: o trabalho em segundo plano vive enquanto o app está aberto. Fechar o app ou recarregar a página no meio ainda interrompe o pedido — o que já estava guardado continua guardado, mas a chamada em andamento não sobrevive ao fechamento.",
    "Nada foi cortado: os fluxos que já trabalhavam em segundo plano (aulas, módulos, laboratório, leitura de links, prática, projeto final, Cérebro) continuam como estavam, e tudo da v3.5.0 segue no lugar.",
  ],
  en: [
    "Fix: leaving the page no longer stops the AI. The LIA chat, GDZ, Atlas, the Project Builder, the adaptive plan and asking LIA inside the spreadsheet (portfolio and finances) now run in the background, like lessons already did: switching tabs midway does not lose the reply, the creation, the module, the project, the plan or the cells — when you come back, the screen shows the progress, the finished result or the error.",
    "Clicking again while the AI is working does not duplicate the call or spend quota twice, and GDZ's cancel-generation button keeps working even if you left and came back midway.",
    "The result is saved inside the job itself, outside the screen: the reply joins the conversation, the creation joins the library, the module and the project join their lists, the plan is delivered and the cells are applied to the saved grid — even if the page is closed the moment the AI finishes.",
    "Honesty: background work lives while the app is open. Closing the app or reloading the page midway still interrupts the request — whatever was already saved stays saved, but the in-flight call does not survive closing.",
    "Nothing was cut: the flows that already worked in the background (lessons, modules, lab, link reading, practice, final project, Brain) remain as they were, and everything from v3.5.0 is still in place.",
  ],
};
