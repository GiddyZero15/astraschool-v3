/**
 * Compatibilidade vazia: o client não usa tRPC.
 *
 * O servidor local mantém suas rotas próprias, mas a interface é local-first
 * e o modo independente (GitHub Pages) não pode depender de `/api/trpc`.
 */
export const trpc = null;
