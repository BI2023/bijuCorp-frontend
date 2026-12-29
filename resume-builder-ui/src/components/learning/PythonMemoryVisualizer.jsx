import { useState } from "react"
import { ArrowRight, ChevronLeft, ChevronRight, Layers, Cpu, RotateCcw, Trash2 } from "lucide-react"

const STEPS = [
  {
    id: 0,
    label: "1. Call foo()",
    activeLine: 1,
    stackFrameActive: true,
    vars: [],
    heap: [],
    narrative:
      "Python pushes a brand-new stack frame for foo() onto the Call Stack to hold its local variable names.",
  },
  {
    id: 1,
    label: "2. x = 10",
    activeLine: 2,
    stackFrameActive: true,
    vars: [{ name: "x", target: "0x7f1a01", highlight: true }],
    heap: [
      {
        addr: "0x7f1a01",
        type: "int",
        value: "10",
        refCount: "cached (small int)",
        status: "active",
      },
    ],
    narrative:
      "The integer object 10 lives on the Private Heap (reused from CPython's -5..256 small-int cache). The local name 'x' on the stack stores a reference pointing to 0x7f1a01.",
  },
  {
    id: 2,
    label: "3. y = [1, 2, 3]",
    activeLine: 3,
    stackFrameActive: true,
    vars: [
      { name: "x", target: "0x7f1a01", highlight: false },
      { name: "y", target: "0x7f4c88", highlight: true },
    ],
    heap: [
      {
        addr: "0x7f1a01",
        type: "int",
        value: "10",
        refCount: "cached (small int)",
        status: "active",
      },
      {
        addr: "0x7f4c88",
        type: "list",
        value: "[1, 2, 3]",
        refCount: "refcnt = 1",
        status: "active",
      },
    ],
    narrative:
      "A new list object [1, 2, 3] is allocated on the Private Heap at 0x7f4c88 with refcnt = 1. Local name 'y' lives in foo()'s stack frame and points to it.",
  },
  {
    id: 3,
    label: "4. foo() finishes",
    activeLine: 4,
    stackFrameActive: false,
    vars: [],
    heap: [
      {
        addr: "0x7f1a01",
        type: "int",
        value: "10",
        refCount: "kept in small-int cache",
        status: "cached",
      },
      {
        addr: "0x7f4c88",
        type: "list",
        value: "[1, 2, 3]",
        refCount: "refcnt = 0 -> Freed!",
        status: "freed",
      },
    ],
    narrative:
      "foo() finishes: its stack frame is popped automatically (no GC involved). With 'y' gone, the list's refcnt drops to 0 and Python immediately reclaims it from the heap!",
  },
]

const CODE_LINES = [
  "def foo():",
  "    x = 10",
  "    y = [1, 2, 3]",
  "# foo() returns -> frame popped",
]

export default function PythonMemoryVisualizer() {
  const [stepIndex, setStepIndex] = useState(2)
  const step = STEPS[stepIndex]

  return (
    <div className="my-8 rounded-2xl border border-teal-500/30 bg-slate-900/70 p-5 md:p-6 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
            Interactive Walkthrough
          </span>
          <h3 className="text-lg font-bold text-slate-100 mt-0.5">
            Watch Stack &amp; Heap Step-by-Step
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            disabled={stepIndex === 0}
            aria-label="Previous execution step"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-700 bg-slate-800 text-slate-200 hover:border-teal-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Prev
          </button>
          <button
            type="button"
            onClick={() => setStepIndex((prev) => Math.min(STEPS.length - 1, prev + 1))}
            disabled={stepIndex === STEPS.length - 1}
            aria-label="Next execution step"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-teal-500/50 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setStepIndex(0)}
            aria-label="Reset walkthrough"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-700 bg-slate-800/70 text-slate-400 hover:text-white transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Step selector pills */}
      <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label="Execution steps">
        {STEPS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStepIndex(idx)}
            aria-pressed={stepIndex === idx}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-all border ${
              stepIndex === idx
                ? "bg-teal-500/20 text-teal-300 border-teal-400/60 shadow-sm"
                : "bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Mini code tracker */}
      <div className="mb-5 rounded-xl border border-slate-800 bg-slate-950/90 p-3 font-mono text-xs sm:text-sm">
        {CODE_LINES.map((line, idx) => {
          const isActive = step.activeLine === idx + 1
          return (
            <div
              key={idx}
              className={`px-2.5 py-1 rounded flex items-center gap-2 transition-colors ${
                isActive
                  ? "bg-teal-500/15 text-teal-200 border-l-2 border-teal-400"
                  : "text-slate-500 border-l-2 border-transparent"
              }`}
            >
              <span className="w-4 text-right select-none opacity-60">{idx + 1}</span>
              <span className="whitespace-pre">{line}</span>
            </div>
          )
        })}
      </div>

      {/* Side-by-side Stack and Heap panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Call Stack Panel */}
        <div className="rounded-xl border border-cyan-500/30 bg-slate-950/75 p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              <span className="text-sm font-bold text-cyan-300">Call Stack</span>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
              Auto-freed (LIFO)
            </span>
          </div>

          {step.stackFrameActive ? (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 p-3 flex-grow">
              <div className="text-xs font-mono text-cyan-300/90 pb-2 mb-2.5 border-b border-cyan-500/20 flex items-center justify-between">
                <span>Frame: foo()</span>
                <span className="text-[11px] text-cyan-400/80">ACTIVE</span>
              </div>

              {step.vars.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-3">
                  Local namespace initialized (no local variables bound yet)...
                </p>
              ) : (
                <ul className="space-y-2">
                  {step.vars.map((v) => (
                    <li
                      key={v.name}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg font-mono text-xs border transition-colors ${
                        v.highlight
                          ? "bg-cyan-500/15 border-cyan-400/50 text-cyan-100"
                          : "bg-slate-900/80 border-slate-800 text-slate-300"
                      }`}
                    >
                      <span className="font-bold">{v.name}</span>
                      <span className="flex items-center gap-1.5 text-cyan-300">
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{v.target}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-700 bg-slate-900/40 p-4 text-center flex-grow flex flex-col justify-center">
              <p className="text-xs font-mono text-slate-300 font-semibold">
                foo() frame popped automatically
              </p>
              <p className="text-xs text-slate-500 mt-1">
                No Garbage Collector needed — stack pointer simply unwinds.
              </p>
            </div>
          )}
        </div>

        {/* Private Heap Panel */}
        <div className="rounded-xl border border-teal-500/30 bg-slate-950/75 p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-teal-400" aria-hidden="true" />
              <span className="text-sm font-bold text-teal-300">Private Heap</span>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-teal-500/10 text-teal-300 border border-teal-500/20">
              RefCount + GC
            </span>
          </div>

          {step.heap.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 bg-slate-900/30 p-4 text-center flex-grow flex items-center justify-center">
              <p className="text-xs text-slate-500 italic">
                Waiting for foo() to allocate or reference heap objects...
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 flex-grow">
              {step.heap.map((obj) => (
                <li
                  key={obj.addr}
                  className={`rounded-lg border p-3 font-mono text-xs transition-all ${
                    obj.status === "freed"
                      ? "border-rose-500/40 bg-rose-950/20 text-rose-200/80"
                      : obj.status === "cached"
                        ? "border-amber-500/30 bg-amber-950/15 text-amber-200"
                        : "border-teal-500/35 bg-teal-950/20 text-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-bold flex items-center gap-1.5">
                      {obj.status === "freed" && (
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                      )}
                      <span className={obj.status === "freed" ? "line-through opacity-75" : ""}>
                        {obj.type}({obj.value})
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-400">{obj.addr}</span>
                  </div>
                  <div className="text-[11px] opacity-90">{obj.refCount}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Live narrative bar */}
      <div
        aria-live="polite"
        className="mt-4 rounded-xl bg-slate-950/80 border border-slate-800 px-4 py-3 text-sm text-slate-300 leading-relaxed"
      >
        <span className="font-semibold text-teal-400 mr-2">What happens:</span>
        {step.narrative}
      </div>
    </div>
  )
}
