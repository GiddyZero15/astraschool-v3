// Prepara o artefato estático do GitHub Pages depois do Vite build.
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const outDir = path.resolve(import.meta.dirname, "..", process.argv[2] || "dist/pages");
const obrigatorios = [
  "index.html",
  "manifest.webmanifest",
  "sw.js",
  "offline.html",
  "baixar.html",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
];

for (const arquivo of obrigatorios) {
  if (!existsSync(path.join(outDir, arquivo))) {
    throw new Error(`Artefato do Pages sem ${arquivo}. Rode o build completo.`);
  }
}

// Ferramenta de desenvolvimento nunca vai para o site público.
rmSync(path.join(outDir, "__zeros__"), { recursive: true, force: true });

// Fallback de rota do GitHub Pages e bypass do Jekyll.
copyFileSync(path.join(outDir, "index.html"), path.join(outDir, "404.html"));
writeFileSync(path.join(outDir, ".nojekyll"), "");

const index = readFileSync(path.join(outDir, "index.html"), "utf8");
const manifest = readFileSync(path.join(outDir, "manifest.webmanifest"), "utf8");
const sw = readFileSync(path.join(outDir, "sw.js"), "utf8");
for (const [nome, conteudo] of [["index.html", index], ["manifest", manifest], ["sw.js", sw]]) {
  if (conteudo.includes("debug-collector") || conteudo.includes("__zeros__/debug")) {
    throw new Error(`${nome} ainda referencia o coletor de debug.`);
  }
}
if (!index.includes("/astraschool-v3/manifest.webmanifest")) {
  throw new Error("index.html do Pages não aponta para o manifest sob /astraschool-v3/.");
}
if (manifest.includes('"/icons/') || manifest.includes('"scope": "/"')) {
  throw new Error("manifest do Pages ainda usa caminho absoluto fora do subcaminho.");
}
console.log(`GitHub Pages pronto em ${path.relative(process.cwd(), outDir) || outDir}`);
