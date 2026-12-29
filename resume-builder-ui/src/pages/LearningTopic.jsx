"use client"

import { useEffect, useRef, useState } from "react"
import { Link, useLocation, useParams } from "react-router-dom"
import { LEARNING_TOPICS } from "../data/learning"
import { ROUTES } from "../utils/constants"
import CodeBlock from "../components/learning/CodeBlock"
import PythonMemoryVisualizer from "../components/learning/PythonMemoryVisualizer"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
  Home,
  Layers,
  ListChecks,
  Sparkles,
  XCircle,
} from "lucide-react"

const CARD_ACCENTS = {
  cyan: {
    border: "border-cyan-500/30",
    bg: "bg-cyan-950/15",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    dot: "bg-cyan-400",
    title: "text-cyan-300",
  },
  teal: {
    border: "border-teal-500/30",
    bg: "bg-teal-950/15",
    badge: "bg-teal-500/15 text-teal-300 border-teal-500/30",
    dot: "bg-teal-400",
    title: "text-teal-300",
  },
  amber: {
    border: "border-amber-500/30",
    bg: "bg-amber-950/15",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-400",
    title: "text-amber-300",
  },
  rose: {
    border: "border-rose-500/30",
    bg: "bg-rose-950/15",
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    dot: "bg-rose-400",
    title: "text-rose-300",
  },
  emerald: {
    border: "border-emerald-500/30",
    bg: "bg-emerald-950/15",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dot: "bg-emerald-400",
    title: "text-emerald-300",
  },
}

function renderInlineCode(text) {
  if (!text || !text.includes("`")) return text
  const parts = text.split(/(`[^`]+`)/g)
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-800/90 text-teal-300 font-mono text-[0.88em] border border-slate-700/70"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    return part
  })
}

export default function LearningTopic() {
  const { id } = useParams()
  const location = useLocation()
  const topic = LEARNING_TOPICS.find((item) => item.id === id)

  const [activeSectionId, setActiveSectionId] = useState(
    topic?.sections?.[0]?.id || ""
  )
  const [allExpanded, setAllExpanded] = useState(false)
  const qaContainerRef = useRef(null)

  const tocItems = topic
    ? [
        ...topic.sections.map((s) => ({ id: s.id, title: s.title })),
        ...(topic.interviewQuestions?.length
          ? [{ id: "interview-qa", title: "Interview Questions & Answers" }]
          : []),
        ...(topic.cheatSheet?.length
          ? [{ id: "quick-revision", title: "Quick Revision Cheat Sheet" }]
          : []),
      ]
    : []

  // Update page title & handle hash deep links
  useEffect(() => {
    if (!topic) return undefined
    const prevTitle = document.title
    document.title = `${topic.title} | bijuCorp Learning Hub`

    if (location.hash) {
      const targetId = location.hash.replace("#", "")
      const targetEl = document.getElementById(targetId)
      if (targetEl) {
        window.setTimeout(() => {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" })
        }, 60)
      }
    } else {
      window.scrollTo(0, 0)
    }

    return () => {
      document.title = prevTitle
    }
  }, [topic, location.hash])

  // Track active TOC section while scrolling
  useEffect(() => {
    if (!topic || typeof IntersectionObserver === "undefined") return undefined

    const ids = [
      ...topic.sections.map((s) => s.id),
      "interview-qa",
      "quick-revision",
    ]
    const elements = ids
      .map((sectionId) => document.getElementById(sectionId))
      .filter(Boolean)

    if (elements.length === 0) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible.length > 0) {
          setActiveSectionId(visible[0].target.id)
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0.05 }
    )

    elements.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [topic])

  const handleToggleAllQuestions = () => {
    const container = qaContainerRef.current
    if (!container) return
    const nextOpen = !allExpanded
    container.querySelectorAll("details").forEach((detailEl) => {
      detailEl.open = nextOpen
    })
    setAllExpanded(nextOpen)
  }

  const syncExpandedState = () => {
    const container = qaContainerRef.current
    if (!container) return
    const items = Array.from(container.querySelectorAll("details"))
    setAllExpanded(items.length > 0 && items.every((el) => el.open))
  }

  if (!topic) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <main className="text-center max-w-md rounded-2xl border border-slate-800 bg-slate-900/60 p-8">
          <h1 className="text-2xl font-bold text-slate-100 mb-3">
            Learning Topic Not Found
          </h1>
          <p className="text-slate-400 text-sm mb-6">
            The study guide you requested could not be found in the Learning Hub.
          </p>
          <Link
            to={ROUTES.STUDY_DOCS}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-500 text-slate-950 font-semibold text-sm hover:bg-teal-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to Learning Hub
          </Link>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <a href="#topic-main" className="skip-link">
        Skip to study guide
      </a>

      {/* Top Sticky Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={ROUTES.STUDY_DOCS}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white hover:border-teal-500/50 transition-colors text-sm font-medium shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Learning Hub</span>
            </Link>

            <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-2 text-xs text-slate-400 min-w-0">
              <span>/</span>
              <span className="text-teal-400 font-medium">{topic.category}</span>
              <span>/</span>
              <span className="text-slate-200 truncate">{topic.title}</span>
            </nav>
          </div>

          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 transition-colors text-sm font-medium shrink-0"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Home</span>
          </Link>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 md:py-10 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-8 xl:gap-12 items-start">
          {/* Desktop Sidebar: Topics + On This Page */}
          <aside
            aria-label="Study guide navigation"
            className="hidden lg:block sticky top-24 space-y-6 max-h-[calc(100vh-7rem)] overflow-y-auto pr-1"
          >
            {/* Topics list */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                <BookOpen className="w-3.5 h-3.5 text-teal-400" aria-hidden="true" />
                <span>Topics ({LEARNING_TOPICS.length})</span>
              </div>
              <nav aria-label="Learning topics">
                <ul className="space-y-1">
                  {LEARNING_TOPICS.map((item) => {
                    const isCurrent = item.id === topic.id
                    return (
                      <li key={item.id}>
                        <Link
                          to={`${ROUTES.STUDY_DOCS}/${item.id}`}
                          aria-current={isCurrent ? "page" : undefined}
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-colors ${
                            isCurrent
                              ? "bg-teal-500/15 text-teal-300 border border-teal-500/30 font-semibold"
                              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                          }`}
                        >
                          <span aria-hidden="true">{item.emoji}</span>
                          <span className="truncate">{item.shortTitle || item.title}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </nav>
            </div>

            {/* On This Page TOC */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                On This Page
              </div>
              <nav aria-label="Table of contents">
                <ul className="space-y-1 border-l border-slate-800 pl-3">
                  {tocItems.map((item) => {
                    const isActive = activeSectionId === item.id
                    return (
                      <li key={item.id}>
                        <a
                          href={`#${item.id}`}
                          className={`block py-1.5 text-xs leading-snug transition-colors ${
                            isActive
                              ? "text-teal-300 font-semibold"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {item.title}
                        </a>
                      </li>
                    )
                  })}
                </ul>
              </nav>
            </div>
          </aside>

          {/* Main Article */}
          <main id="topic-main" tabIndex={-1} className="min-w-0">
            <article>
              {/* Topic Header */}
              <div className="rounded-3xl border border-slate-800 bg-slate-900/60 backdrop-blur-xl p-6 sm:p-8 md:p-10 mb-8 relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl"
                />
                <div className="relative z-10">
                  <div className="flex flex-wrap items-center gap-2.5 mb-4">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-teal-500/15 text-teal-300 border border-teal-500/30">
                      <span aria-hidden="true">{topic.emoji}</span>
                      <span>{topic.badge || topic.category}</span>
                    </span>
                    <span className="px-3 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
                      {topic.difficulty}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400 ml-auto">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {topic.readTime}
                    </span>
                  </div>

                  <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold bg-gradient-to-r from-teal-300 via-cyan-300 to-white bg-clip-text text-transparent mb-4 leading-tight">
                    {topic.title}
                  </h1>

                  <p className="text-base sm:text-lg text-slate-300 leading-relaxed mb-6">
                    {topic.summary}
                  </p>

                  <div className="flex flex-wrap gap-2 mb-6">
                    {topic.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-3 py-1 rounded-full bg-slate-950/80 border border-slate-800 text-xs text-slate-400"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {topic.introCallout && (
                    <div className="rounded-2xl border border-teal-500/30 bg-teal-500/10 p-4 sm:p-5">
                      <div className="flex items-start gap-3">
                        <Sparkles
                          className="w-5 h-5 text-teal-300 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-bold text-teal-200 mb-1">
                            {topic.introCallout.title}
                          </p>
                          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                            {topic.introCallout.text}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile Collapsible TOC */}
              <details className="learning-details lg:hidden mb-8 rounded-2xl border border-slate-800 bg-slate-900/50">
                <summary className="px-5 py-3.5 text-sm font-semibold text-slate-200 cursor-pointer">
                  Table of Contents ({tocItems.length} sections)
                </summary>
                <div className="px-5 pb-4 pt-1 border-t border-slate-800/80">
                  <ul className="space-y-1.5">
                    {tocItems.map((item) => (
                      <li key={item.id}>
                        <a
                          href={`#${item.id}`}
                          className="block py-1 text-sm text-slate-300 hover:text-teal-300"
                        >
                          {item.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>

              {/* Content Sections */}
              <div className="space-y-10">
                {topic.sections.map((section, sectionIdx) => (
                  <section
                    key={section.id}
                    id={section.id}
                    className="scroll-mt-24 rounded-3xl border border-slate-800/90 bg-slate-900/40 p-6 sm:p-8"
                  >
                    <div className="mb-5">
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-teal-400">
                        Section {String(sectionIdx + 1).padStart(2, "0")}
                      </span>
                      <h2 className="text-2xl sm:text-3xl font-bold text-slate-100 mt-1">
                        {section.title}
                      </h2>
                      {section.subtitle && (
                        <p className="text-sm text-slate-400 mt-1">{section.subtitle}</p>
                      )}
                    </div>

                    {section.lead && (
                      <p className="text-slate-300 leading-relaxed mb-6">{section.lead}</p>
                    )}

                    {/* Dual Cards (Stack vs Heap, Inc vs Dec, Leaks vs Best Practices) */}
                    {section.dualCards && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-6">
                        {section.dualCards.map((card) => {
                          const style = CARD_ACCENTS[card.accent] || CARD_ACCENTS.teal
                          return (
                            <div
                              key={card.id}
                              className={`rounded-2xl border ${style.border} ${style.bg} p-5`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                                <h3 className={`text-lg font-bold ${style.title}`}>
                                  {card.title}
                                </h3>
                                {card.badge && (
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${style.badge}`}
                                  >
                                    {card.badge}
                                  </span>
                                )}
                              </div>
                              <ul className="space-y-2.5">
                                {card.points.map((pt, idx) => (
                                  <li
                                    key={idx}
                                    className="flex items-start gap-2.5 text-sm text-slate-300 leading-relaxed"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={`w-1.5 h-1.5 rounded-full ${style.dot} shrink-0 mt-2`}
                                    />
                                    <span>{pt}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {/* pymalloc / Layered Tiers */}
                    {section.tiers && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-6">
                        {section.tiers.map((tier, idx) => (
                          <div
                            key={tier.name}
                            className="rounded-2xl border border-slate-700/80 bg-slate-950/70 p-5 flex flex-col"
                          >
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-xs font-mono text-slate-500">
                                Tier {idx + 1}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-md bg-teal-500/15 text-teal-300 font-mono text-xs font-semibold border border-teal-500/30">
                                {tier.size}
                              </span>
                            </div>
                            <h3 className="text-lg font-bold text-slate-100 mb-2">
                              {tier.name}
                            </h3>
                            <p className="text-sm text-slate-400 leading-relaxed">
                              {tier.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Bullets List */}
                    {section.bullets && (
                      <ul className="space-y-3 my-5">
                        {section.bullets.map((bullet, idx) => (
                          <li
                            key={idx}
                            className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-300 leading-relaxed"
                          >
                            <strong className="text-teal-300 font-semibold block sm:inline sm:mr-2">
                              {bullet.label}:
                            </strong>
                            <span>{bullet.text}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Code Example */}
                    {section.codeExample && (
                      <CodeBlock
                        title={section.codeExample.title}
                        language={section.codeExample.language}
                        code={section.codeExample.code}
                        caption={section.codeExample.caption}
                      />
                    )}

                    {/* Mental Model Mapping Box */}
                    {section.mappingBox && (
                      <div className="my-6 rounded-2xl border border-slate-700/80 bg-slate-950/80 p-5">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-3">
                          {section.mappingBox.title}
                        </h3>
                        <ul className="space-y-2.5">
                          {section.mappingBox.items.map((item, idx) => (
                            <li
                              key={idx}
                              className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3 text-sm"
                            >
                              <span className="font-semibold text-slate-100">
                                {item.left}
                              </span>
                              <ArrowRight
                                className="w-4 h-4 text-teal-400 hidden sm:block shrink-0"
                                aria-hidden="true"
                              />
                              <span
                                className={`font-mono text-xs sm:text-sm font-semibold px-2.5 py-1 rounded-lg w-fit ${
                                  item.accent === "cyan"
                                    ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                                    : "bg-teal-500/15 text-teal-300 border border-teal-500/30"
                                }`}
                              >
                                {item.right}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Interactive Stack vs Heap Visualizer */}
                    {section.interactiveVisualizer === "python-stack-heap" && (
                      <PythonMemoryVisualizer />
                    )}

                    {/* Summary Verdicts (Check vs Cross) */}
                    {section.summaryVerdicts && (
                      <div className="my-6">
                        <h3 className="text-base font-bold text-slate-200 mb-3">
                          Key Summary
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {section.summaryVerdicts.map((verdict, idx) => {
                            const isYes = verdict.type === "yes"
                            return (
                              <div
                                key={idx}
                                className={`rounded-2xl border p-5 flex items-start gap-3.5 ${
                                  isYes
                                    ? "border-emerald-500/35 bg-emerald-950/20"
                                    : "border-rose-500/35 bg-rose-950/20"
                                }`}
                              >
                                {isYes ? (
                                  <CheckCircle2
                                    className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <XCircle
                                    className="w-6 h-6 text-rose-400 shrink-0 mt-0.5"
                                    aria-hidden="true"
                                  />
                                )}
                                <div>
                                  <p
                                    className={`font-bold text-sm sm:text-base mb-1 ${
                                      isYes ? "text-emerald-200" : "text-rose-200"
                                    }`}
                                  >
                                    {verdict.title}
                                  </p>
                                  <p className="text-sm text-slate-300 leading-relaxed">
                                    {verdict.description}
                                  </p>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Warning / Info Callout */}
                    {section.callout && (
                      <div className="my-6 rounded-2xl border border-amber-500/35 bg-amber-950/20 p-5 flex items-start gap-3.5">
                        <AlertTriangle
                          className="w-5 h-5 text-amber-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-bold text-amber-200 text-sm sm:text-base mb-1">
                            {section.callout.title}
                          </p>
                          <p className="text-sm text-slate-300 leading-relaxed">
                            {section.callout.text}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Semantic Comparison Table */}
                    {section.comparisonTable && (
                      <div className="my-6 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/70">
                        <table className="w-full text-left border-collapse text-sm">
                          <caption className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-400 bg-slate-900/80 border-b border-slate-800">
                            {section.comparisonTable.caption}
                          </caption>
                          <thead>
                            <tr className="border-b border-slate-800 bg-slate-900/50">
                              {section.comparisonTable.headers.map((header) => (
                                <th
                                  key={header}
                                  scope="col"
                                  className="px-4 py-3 font-semibold text-teal-300"
                                >
                                  {header}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/70">
                            {section.comparisonTable.rows.map((row, rowIdx) => (
                              <tr key={rowIdx} className="hover:bg-slate-900/40">
                                <th
                                  scope="row"
                                  className="px-4 py-3 font-semibold text-slate-200 whitespace-nowrap align-top"
                                >
                                  {row[0]}
                                </th>
                                <td className="px-4 py-3 text-slate-300 align-top">
                                  {row[1]}
                                </td>
                                <td className="px-4 py-3 text-slate-300 align-top">
                                  {row[2]}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                ))}

                {/* Interview Questions & Answers Accordion */}
                {topic.interviewQuestions?.length > 0 && (
                  <section
                    id="interview-qa"
                    aria-labelledby="interview-qa-heading"
                    className="scroll-mt-24 rounded-3xl border border-slate-800/90 bg-slate-900/40 p-6 sm:p-8"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-purple-400">
                          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Interview Prep
                        </span>
                        <h2
                          id="interview-qa-heading"
                          className="text-2xl sm:text-3xl font-bold text-slate-100 mt-1"
                        >
                          Top Interview Questions &amp; Answers
                        </h2>
                      </div>

                      <button
                        type="button"
                        onClick={handleToggleAllQuestions}
                        aria-expanded={allExpanded}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-700 bg-slate-950/70 text-slate-300 hover:text-white hover:border-teal-500/60 transition-colors"
                      >
                        {allExpanded ? "Collapse all" : "Expand all"}
                      </button>
                    </div>

                    <div ref={qaContainerRef} className="space-y-3">
                      {topic.interviewQuestions.map((qa, idx) => (
                        <details
                          key={idx}
                          onToggle={syncExpandedState}
                          className="learning-details rounded-2xl border border-slate-800 bg-slate-950/70 hover:border-slate-700 transition-colors"
                        >
                          <summary className="px-5 py-4 text-sm sm:text-base font-semibold text-slate-100 cursor-pointer select-none">
                            <span>
                              Q{idx + 1}. {renderInlineCode(qa.question)}
                            </span>
                          </summary>
                          <div className="px-5 pb-5 pt-1 text-sm sm:text-base text-slate-300 leading-relaxed border-t border-slate-800/70">
                            {renderInlineCode(qa.answer)}
                          </div>
                        </details>
                      ))}
                    </div>
                  </section>
                )}

                {/* Quick Revision Cheat Sheet */}
                {topic.cheatSheet?.length > 0 && (
                  <section
                    id="quick-revision"
                    aria-labelledby="quick-revision-heading"
                    className="scroll-mt-24 rounded-3xl border border-teal-500/30 bg-gradient-to-br from-slate-900/80 to-teal-950/20 p-6 sm:p-8"
                  >
                    <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-teal-400 mb-1">
                      <ListChecks className="w-4 h-4" aria-hidden="true" />
                      <span>Fast Recap</span>
                    </div>
                    <h2
                      id="quick-revision-heading"
                      className="text-2xl sm:text-3xl font-bold text-slate-100 mb-5"
                    >
                      Quick Revision Cheat Sheet
                    </h2>

                    <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {topic.cheatSheet.map((item) => (
                        <div
                          key={item.label}
                          className="rounded-2xl border border-slate-800 bg-slate-950/75 p-4"
                        >
                          <dt className="text-xs font-mono uppercase tracking-wider text-teal-300 font-semibold mb-1.5 flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                            {item.label}
                          </dt>
                          <dd className="text-sm text-slate-300 leading-relaxed">
                            {renderInlineCode(item.value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}
              </div>

              {/* Bottom Navigation */}
              <footer className="mt-10 pt-8 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <Link
                  to={ROUTES.STUDY_DOCS}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:border-teal-500 hover:text-white transition-colors font-semibold text-sm"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Back to Learning Hub</span>
                </Link>

                <Link
                  to={ROUTES.HOME}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-slate-400 hover:text-teal-300 transition-colors font-medium text-sm"
                >
                  <span>Explore bijuCorp Home</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </footer>
            </article>
          </main>
        </div>
      </div>
    </div>
  )
}
