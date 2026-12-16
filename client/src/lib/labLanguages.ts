/**
 * Linguagens do laboratório.
 *
 * Quatro rodam de verdade dentro do navegador, sem instalar nada na máquina:
 * JavaScript, TypeScript, Python (Pyodide) e SQL (SQLite em WebAssembly). As
 * demais abrem o editor com o código inicial certo, destaque de arquivo e
 * análise da LIA — sem execução, porque exigiriam um compilador instalado no
 * computador de quem usa. Melhor dizer isso na cara do que fingir que executa.
 */

export type LabLanguageId =
  | "javascript" | "typescript" | "python" | "java" | "csharp" | "cpp" | "c"
  | "go" | "rust" | "php" | "ruby" | "kotlin" | "swift" | "sql" | "bash" | "verse";

/** Motor que executa a linguagem no navegador. */
export type LabEngine = "javascript" | "typescript" | "python" | "sql";

export type LabLanguage = {
  id: LabLanguageId;
  name: string;
  extension: string;
  /** Roda aqui mesmo, no navegador? */
  runnable: boolean;
  /** Presente somente quando `runnable`. */
  engine?: LabEngine;
  starter: string;
  /** O que o aluno precisa saber sobre COMO isto executa aqui. */
  runNote?: string;
  /** Como executar fora, quando não roda no navegador. */
  howToRun?: string;
};

export const LAB_LANGUAGES: LabLanguage[] = [
  {
    id: "javascript", name: "JavaScript", extension: "js", runnable: true, engine: "javascript",
    runNote: "roda em ambiente isolado, com limite de 10 segundos",
    starter: `function calcularMedia(notas) {\n  const total = notas.reduce((soma, nota) => soma + nota, 0);\n  return total / notas.length;\n}\n\nconsole.log("Média:", calcularMedia([7, 8.5, 9]));`,
  },
  {
    id: "python", name: "Python", extension: "py", runnable: true, engine: "python",
    runNote: "Python real (Pyodide); baixa ≈10 MB na primeira execução",
    starter: `def calcular_media(notas):\n    return sum(notas) / len(notas)\n\nprint("Média:", calcular_media([7, 8.5, 9]))`,
  },
  {
    id: "typescript", name: "TypeScript", extension: "ts", runnable: true, engine: "typescript",
    // O mesmo que o tsx faz: apaga os tipos e executa. Dizer isso evita que o
    // aluno conclua que o código está "sem erro de tipo" só porque rodou.
    runNote: "os tipos são removidos para executar, como no tsx — a conferência de tipos não acontece aqui",
    howToRun: "npx tsx arquivo.ts",
    starter: `function calcularMedia(notas: number[]): number {\n  return notas.reduce((soma, nota) => soma + nota, 0) / notas.length;\n}\n\nconsole.log("Média:", calcularMedia([7, 8.5, 9]));`,
  },
  {
    id: "java", name: "Java", extension: "java", runnable: false,
    howToRun: "java Pratica.java",
    starter: `public class Pratica {\n    static double calcularMedia(double[] notas) {\n        double total = 0;\n        for (double nota : notas) total += nota;\n        return total / notas.length;\n    }\n\n    public static void main(String[] args) {\n        System.out.println("Média: " + calcularMedia(new double[]{7, 8.5, 9}));\n    }\n}`,
  },
  {
    id: "csharp", name: "C#", extension: "cs", runnable: false,
    howToRun: "dotnet run",
    starter: `using System;\nusing System.Linq;\n\nclass Pratica {\n    static double CalcularMedia(double[] notas) => notas.Average();\n\n    static void Main() {\n        Console.WriteLine($"Média: {CalcularMedia(new double[]{7, 8.5, 9})}");\n    }\n}`,
  },
  {
    id: "cpp", name: "C++", extension: "cpp", runnable: false,
    howToRun: "g++ pratica.cpp -o pratica && ./pratica",
    starter: `#include <iostream>\n#include <vector>\n\ndouble calcularMedia(const std::vector<double>& notas) {\n    double total = 0;\n    for (double nota : notas) total += nota;\n    return total / notas.size();\n}\n\nint main() {\n    std::cout << "Média: " << calcularMedia({7, 8.5, 9}) << std::endl;\n}`,
  },
  {
    id: "c", name: "C", extension: "c", runnable: false,
    howToRun: "gcc pratica.c -o pratica && ./pratica",
    starter: `#include <stdio.h>\n\ndouble calcular_media(double notas[], int tamanho) {\n    double total = 0;\n    for (int i = 0; i < tamanho; i++) total += notas[i];\n    return total / tamanho;\n}\n\nint main(void) {\n    double notas[] = {7, 8.5, 9};\n    printf("Média: %.2f\\n", calcular_media(notas, 3));\n    return 0;\n}`,
  },
  {
    id: "go", name: "Go", extension: "go", runnable: false,
    howToRun: "go run pratica.go",
    starter: `package main\n\nimport "fmt"\n\nfunc calcularMedia(notas []float64) float64 {\n\ttotal := 0.0\n\tfor _, nota := range notas {\n\t\ttotal += nota\n\t}\n\treturn total / float64(len(notas))\n}\n\nfunc main() {\n\tfmt.Println("Média:", calcularMedia([]float64{7, 8.5, 9}))\n}`,
  },
  {
    id: "rust", name: "Rust", extension: "rs", runnable: false,
    howToRun: "rustc pratica.rs && ./pratica",
    starter: `fn calcular_media(notas: &[f64]) -> f64 {\n    notas.iter().sum::<f64>() / notas.len() as f64\n}\n\nfn main() {\n    println!("Média: {}", calcular_media(&[7.0, 8.5, 9.0]));\n}`,
  },
  {
    id: "php", name: "PHP", extension: "php", runnable: false,
    howToRun: "php pratica.php",
    starter: `<?php\nfunction calcularMedia(array $notas): float {\n    return array_sum($notas) / count($notas);\n}\n\necho "Média: " . calcularMedia([7, 8.5, 9]) . PHP_EOL;`,
  },
  {
    id: "ruby", name: "Ruby", extension: "rb", runnable: false,
    howToRun: "ruby pratica.rb",
    starter: `def calcular_media(notas)\n  notas.sum / notas.size.to_f\nend\n\nputs "Média: #{calcular_media([7, 8.5, 9])}"`,
  },
  {
    id: "kotlin", name: "Kotlin", extension: "kt", runnable: false,
    howToRun: "kotlinc pratica.kt -include-runtime -d pratica.jar && java -jar pratica.jar",
    starter: `fun calcularMedia(notas: List<Double>) = notas.sum() / notas.size\n\nfun main() {\n    println("Média: \${calcularMedia(listOf(7.0, 8.5, 9.0))}")\n}`,
  },
  {
    id: "swift", name: "Swift", extension: "swift", runnable: false,
    howToRun: "swift pratica.swift",
    starter: `func calcularMedia(_ notas: [Double]) -> Double {\n    notas.reduce(0, +) / Double(notas.count)\n}\n\nprint("Média:", calcularMedia([7, 8.5, 9]))`,
  },
  {
    id: "sql", name: "SQL", extension: "sql", runnable: true, engine: "sql",
    runNote: "SQLite em memória: o banco nasce vazio a cada execução, então crie e popule as tabelas no próprio script",
    howToRun: "Rode no seu banco (psql, MySQL Workbench, DBeaver…)",
    // Precisa ser autossuficiente: sem CREATE/INSERT, o SELECT falharia com
    // "no such table" e pareceria que o laboratório está quebrado.
    starter: `CREATE TABLE notas (aluno_id INTEGER, nota REAL);\n\nINSERT INTO notas (aluno_id, nota) VALUES\n  (1, 7.0), (1, 8.5), (1, 9.0),\n  (2, 5.0), (2, 6.5), (2, 7.0);\n\n-- Média das notas por aluno\nSELECT aluno_id,\n       ROUND(AVG(nota), 2) AS media\nFROM notas\nGROUP BY aluno_id\nHAVING AVG(nota) >= 7\nORDER BY media DESC;`,
  },
  {
    id: "bash", name: "Shell / Bash", extension: "sh", runnable: false,
    howToRun: "bash pratica.sh",
    starter: `#!/usr/bin/env bash\nnotas=(7 8.5 9)\ntotal=0\nfor nota in "\${notas[@]}"; do\n  total=$(echo "$total + $nota" | bc -l)\ndone\necho "Média: $(echo "$total / \${#notas[@]}" | bc -l)"`,
  },
];

/**
 * Verse, a linguagem do UEFN. Só existe dentro do editor da Epic — não há como
 * rodar no navegador nem na máquina —, então aqui é escrever, pedir a análise
 * da LIA e colar no UEFN para compilar.
 */
LAB_LANGUAGES.push({
  id: "verse", name: "Verse", extension: "verse", runnable: false,
  howToRun: "No UEFN: Verse Explorer → crie um dispositivo Verse, cole o código, Build Verse Code e arraste o dispositivo para a ilha",
  starter: `using { /Fortnite.com/Devices }
using { /Verse.org/Simulation }
using { /UnrealEngine.com/Temporary/Diagnostics }

contador_device := class(creative_device):

    @editable
    Botao : button_device = button_device{}

    var Cliques : int = 0

    OnBegin<override>()<suspends> : void =
        Botao.InteractedWithEvent.Subscribe(AoApertar)

    AoApertar(Agente : agent) : void =
        set Cliques += 1
        Print("Cliques: {Cliques}")`,
});

export function findLanguage(id: string): LabLanguage {
  return LAB_LANGUAGES.find((language) => language.id === id) ?? LAB_LANGUAGES[0]!;
}

/** Converte o nome usado no perfil ("Python", "Go"…) no id do laboratório. */
export function languageIdFromName(name: string): LabLanguageId {
  const normalized = name.trim().toLowerCase();
  const direct = LAB_LANGUAGES.find((language) => language.name.toLowerCase() === normalized);
  if (direct) return direct.id;
  if (normalized.startsWith("js") || normalized.includes("javascript")) return "javascript";
  if (normalized.startsWith("ts") || normalized.includes("typescript")) return "typescript";
  if (normalized.startsWith("py")) return "python";
  if (normalized.startsWith("c#") || normalized.includes("csharp")) return "csharp";
  if (normalized.startsWith("c++")) return "cpp";
  if (normalized.includes("bash") || normalized.includes("shell")) return "bash";
  return "javascript";
}
