import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CodeLab } from "./CodeLab";

class WorkerMock {
  onmessage: ((event: MessageEvent) => void) | null = null;
  postMessage() { this.onmessage?.({ data: { output: "Média: 8", error: null } } as MessageEvent); }
  terminate() {}
}

describe("CodeLab", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("executa JavaScript isoladamente e salva um arquivo para abrir fora da plataforma", async () => {
    vi.stubGlobal("Worker", WorkerMock); vi.stubGlobal("URL", { createObjectURL: () => "blob:lab", revokeObjectURL: () => undefined });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ file: "C:/estudo/pratica.js", directory: "C:/estudo", command: "node \"C:/estudo/pratica.js\"", vscodeUrl: "vscode://file/C:/estudo/pratica.js", vscodeFolderUrl: "vscode://file/C:/estudo" }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<CodeLab seed={null} onSaveToNotebook={() => undefined} />);
    await user.click(screen.getByRole("button", { name: /^executar$/i }));
    expect(await screen.findByText(/média: 8/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /salvar arquivo local/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/workspace/file", expect.objectContaining({ method: "POST" })));
    expect(await screen.findByText(/arquivo salvo em seu espaço de trabalho/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /abrir terminal/i })).toBeInTheDocument();
  });
});
