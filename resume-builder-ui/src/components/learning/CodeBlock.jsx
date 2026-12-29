import { useState } from "react"
import { Check, Copy, Terminal } from "lucide-react"

const PYTHON_KEYWORDS = new Set([
  "def",
  "return",
  "if",
  "else",
  "elif",
  "for",
  "in",
  "import",
  "from",
  "as",
  "class",
  "del",
  "is",
  "not",
  "and",
  "or",
  "None",
  "True",
  "False",
  "with",
  "yield",
  "pass",
])

const PYTHON_BUILTINS = new Set([
  "print",
  "id",
  "int",
  "str",
  "list",
  "dict",
  "set",
  "tuple",
  "range",
  "len",
  "type",
  "open",
])

function tokenizePythonLine(line) {
  const tokens = []
  let i = 0

  while (i < line.length) {
    // Comment
    if (line[i] === "#") {
      tokens.push({ type: "comment", value: line.slice(i) })
      break
    }

    // String (single or double quotes, including f-strings)
    if (
      line[i] === '"' ||
      line[i] === "'" ||
      ((line[i] === "f" || line[i] === "r") && (line[i + 1] === '"' || line[i + 1] === "'"))
    ) {
      const start = i
      if (line[i] === "f" || line[i] === "r") i += 1
      const quote = line[i]
      i += 1
      while (i < line.length) {
        if (line[i] === "\\" && i + 1 < line.length) {
          i += 2
          continue
        }
        if (line[i] === quote) {
          i += 1
          break
        }
        i += 1
      }
      tokens.push({ type: "string", value: line.slice(start, i) })
      continue
    }

    // Numbers
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))) {
      const start = i
      while (i < line.length && /[0-9_.]/.test(line[i])) i += 1
      tokens.push({ type: "number", value: line.slice(start, i) })
      continue
    }

    // Identifiers / keywords / builtins
    if (/[A-Za-z_]/.test(line[i])) {
      const start = i
      while (i < line.length && /[A-Za-z0-9_]/.test(line[i])) i += 1
      const word = line.slice(start, i)
      if (PYTHON_KEYWORDS.has(word)) {
        tokens.push({ type: "keyword", value: word })
      } else if (PYTHON_BUILTINS.has(word)) {
        tokens.push({ type: "builtin", value: word })
      } else {
        tokens.push({ type: "ident", value: word })
      }
      continue
    }

    // Plain character
    tokens.push({ type: "plain", value: line[i] })
    i += 1
  }

  return tokens
}

const TOKEN_CLASSES = {
  comment: "text-slate-500 italic",
  string: "text-emerald-300",
  number: "text-amber-300",
  keyword: "text-cyan-300 font-semibold",
  builtin: "text-teal-300",
  ident: "text-slate-100",
  plain: "text-slate-300",
}

export default function CodeBlock({ title, language = "python", code, caption }) {
  const [copied, setCopied] = useState(false)
  const lines = code.split("\n")

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback if clipboard API is unavailable
      setCopied(false)
    }
  }

  return (
    <figure className="my-6 rounded-2xl overflow-hidden border border-slate-800 bg-slate-950/90 shadow-lg">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="w-4 h-4 text-teal-400 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-200 truncate">
            {title || "Code Example"}
          </span>
          <span className="px-2 py-0.5 text-[11px] font-mono uppercase tracking-wider rounded bg-slate-800 text-teal-300 border border-slate-700 shrink-0">
            {language}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? `Copied ${title || "code"}` : `Copy ${title || "code"} to clipboard`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white hover:border-teal-500/60 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
        <span className="sr-only" aria-live="polite">
          {copied ? "Code copied to clipboard" : ""}
        </span>
      </div>

      <div className="overflow-x-auto p-4 font-mono text-sm leading-relaxed">
        <pre className="m-0">
          <code>
            {lines.map((line, lineIdx) => (
              <div key={lineIdx} className="flex">
                <span
                  aria-hidden="true"
                  className="select-none w-8 pr-4 text-right text-slate-600 shrink-0"
                >
                  {lineIdx + 1}
                </span>
                <span className="whitespace-pre">
                  {language === "python"
                    ? tokenizePythonLine(line).map((tok, tokIdx) => (
                        <span key={tokIdx} className={TOKEN_CLASSES[tok.type]}>
                          {tok.value}
                        </span>
                      ))
                    : line}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>

      {caption && (
        <figcaption className="px-4 py-2.5 text-xs text-slate-400 bg-slate-900/50 border-t border-slate-800/80">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
