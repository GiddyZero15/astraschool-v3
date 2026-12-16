import { useEffect, useState } from "react";
import { assinarPratica, lerPratica, type PraticaDaAula } from "./pratica";

/**
 * A prática de uma aula, sempre atual.
 *
 * A aba de leitura, a aba de prática e o cartão de domínio mostram a mesma
 * prática: quando uma grava, as outras precisam saber sem que alguém passe o
 * estado de mão em mão.
 */
export function usePratica(chave: string): PraticaDaAula {
  const [pratica, setPratica] = useState(() => lerPratica(chave));
  useEffect(() => {
    setPratica(lerPratica(chave));
    return assinarPratica(() => setPratica(lerPratica(chave)));
  }, [chave]);
  return pratica;
}
