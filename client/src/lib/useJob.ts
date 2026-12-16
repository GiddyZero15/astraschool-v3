import { useEffect, useState } from "react";
import { activeJobs, getJob, subscribe, type Job } from "./backgroundJobs";

/**
 * Reconecta a tela a um trabalho da LIA. Se o aluno saiu e voltou, ele
 * reencontra o texto já escrito e continua vendo o resto chegar.
 */
export function useJob(key: string | null): Job | null {
  const [job, setJob] = useState<Job | null>(() => (key ? getJob(key) : null));

  useEffect(() => {
    if (!key) {
      setJob(null);
      return;
    }
    setJob(getJob(key));
    return subscribe(key, setJob);
  }, [key]);

  return job;
}

/** Todos os trabalhos rodando agora — para o aviso global. */
export function useActiveJobs(): Job[] {
  const [list, setList] = useState<Job[]>(() => activeJobs());
  useEffect(
    () =>
      subscribe("*", () => {
        const next = activeJobs();
        // só re-renderiza se o conjunto realmente mudou — um novo array a cada
        // aviso fazia a página inteira redesenhar sem necessidade
        setList((current) => {
          const same =
            current.length === next.length &&
            current.every((job, index) => job.key === next[index]?.key && job.status === next[index]?.status);
          return same ? current : next;
        });
      }),
    [],
  );
  return list;
}
