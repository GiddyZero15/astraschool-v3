/**
 * Compatibilidade local: o AstraSchool não tem conta de usuário no client.
 * Mantido apenas para não quebrar imports antigos; não faz rede nem login.
 */
export function useAuth() {
  return {
    user: null,
    loading: false,
    error: null,
    isAuthenticated: false,
    refresh: async () => undefined,
    logout: async () => undefined,
  };
}
