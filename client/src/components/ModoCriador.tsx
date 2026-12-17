import React, { useEffect, useState } from "react";
import { Rocket } from "lucide-react";
import { assinarModoCriador, definirModoCriador, modoCriadorLigado } from "../lib/modoCriador";

/**
 * Interruptor do Modo Criador — explorar tudo / potencial máximo, honesto:
 * usa o motor gratuito mais forte que a chave da pessoa alcança, o contexto
 * mais completo do Cérebro e respostas mais profundas. Não fura cota nem
 * desbloqueia modelo pago sem crédito; o limite é a chave/cota da pessoa.
 */
export function InterruptorModoCriador({ idioma = "pt" }: { idioma?: "pt" | "en" }) {
  const [ligado, setLigado] = useState(modoCriadorLigado);
  useEffect(() => assinarModoCriador(setLigado), []);
  const pt = idioma === "pt";
  return (
    <div className="mt-modo-criador">
      <Rocket size={20} aria-hidden="true" />
      <span>
        <strong>{pt ? "Modo Criador — explorar tudo" : "Creator Mode — explore everything"}</strong>
        <small>
          {pt
            ? "Potencial máximo com a sua chave: motor gratuito mais forte disponível, memória completa do Cérebro e respostas mais profundas. Não fura cota nem desbloqueia modelo pago sem crédito — o limite continua sendo a sua chave e a sua cota, e cada exploração gasta pedido como uma conversa."
            : "Maximum potential with your own key: the strongest free engine available, full Brain memory and deeper answers. It does not bypass quota or unlock paid models without credit — the limit remains your key and your quota, and each exploration spends a request like any conversation."}
        </small>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-label={pt ? "Modo Criador — explorar tudo" : "Creator Mode — explore everything"}
        className={ligado ? "on" : ""}
        onClick={() => definirModoCriador(!ligado)}
      >
        {ligado ? (pt ? "Ligado" : "On") : (pt ? "Ligar" : "Turn on")}
      </button>
    </div>
  );
}
