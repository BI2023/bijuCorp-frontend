"use client"

import { useState, useEffect, useMemo } from "react"
import { Link } from "react-router-dom"
import { ROUTES } from "../utils/constants"
import { LEARNING_TOPICS, LEARNING_CATEGORIES } from "../data/learning"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  HelpCircle,
  Layers,
  Lightbulb,
  Search,
  Sparkles,
  X,
} from "lucide-react"

export default function StudyDocs() {
  const fullText = "bijuCorp Learning Hub"
  const [text, setText] = useState(fullText)
  const [isDeleting, setIsDeleting] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("All")

  // Update document title for accessibility
  useEffect(() => {
    const prevTitle = document.title
    document.title = "Learning Hub | bijuCorp"
    return () => {
      document.title = prevTitle
    }
  }, [])

  // Typing animation that respects prefers-reduced-motion
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)")
    if (mediaQuery.matches) {
      setText(fullText)
      return undefined
    }

    let timeout
    const typingSpeed = 95
    const deletingSpeed = 45
    const pauseTime = 2400

    const handleTyping = () => {
      setText((prev) =>
        isDeleting
          ? fullText.substring(0, prev.length - 1)
          : fullText.substring(0, prev.length + 1)
      )
    }

    if (!isDeleting && text === fullText) {
      timeout = window.setTimeout(() => setIsDeleting(true), pauseTime)
    } else if (isDeleting && text === "") {
      setIsDeleting(false)
    } else {
      timeout = window.setTimeout(handleTyping, isDeleting ? deletingSpeed : typingSpeed)
    }

    return () => window.clearTimeout(timeout)
  }, [text, isDeleting])

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return LEARNING_TOPICS.filter((topic) => {
      const matchesCategory =
        selectedCategory === "All" || topic.category === selectedCategory
      if (!matchesCategory) return false
      if (!q) return true

      const searchable = [
        topic.title,
        topic.summary,
        topic.category,
        ...topic.tags,
        ...topic.highlights,
        ...topic.sections.map((s) => `${s.title} ${s.subtitle || ""}`),
      ]
        .join(" ")
        .toLowerCase()

      return searchable.includes(q)
    })
  }, [searchQuery, selectedCategory])

  const stats = useMemo(() => {
    const totalSections = LEARNING_TOPICS.reduce((acc, t) => acc + t.sections.length, 0)
    const totalQuestions = LEARNING_TOPICS.reduce(
      (acc, t) => acc + (t.interviewQuestions?.length || 0),
      0
    )
    return {
      topics: LEARNING_TOPICS.length,
      sections: totalSections,
      questions: totalQuestions,
    }
  }, [])

  const featuredTopic = LEARNING_TOPICS[0]

  const pillars = [
    {
      icon: <Lightbulb className="w-5 h-5 text-amber-400" aria-hidden="true" />,
      title: "Core Concepts",
      metric: `${stats.sections} Deep-Dive Sections`,
      description: "Under-the-hood explanations with visual walkthroughs and real examples.",
      to: featuredTopic ? `${ROUTES.STUDY_DOCS}/${featuredTopic.id}` : ROUTES.STUDY_DOCS,
    },
    {
      icon: <HelpCircle className="w-5 h-5 text-purple-400" aria-hidden="true" />,
      title: "Interview Questions",
      metric: `${stats.questions} Curated Q&As`,
      description: "Concise, interview-ready answers with expandable self-test accordions.",
      to: featuredTopic
        ? `${ROUTES.STUDY_DOCS}/${featuredTopic.id}#interview-qa`
        : ROUTES.STUDY_DOCS,
    },
    {
      icon: <FileText className="w-5 h-5 text-cyan-400" aria-hidden="true" />,
      title: "Revision Notes",
      metric: "Cheat Sheets Included",
      description: "Quick-scan summaries and comparison tables built for rapid revision.",
      to: featuredTopic
        ? `${ROUTES.STUDY_DOCS}/${featuredTopic.id}#quick-revision`
        : ROUTES.STUDY_DOCS,
    },
    {
      icon: <BookOpen className="w-5 h-5 text-teal-400" aria-hidden="true" />,
      title: "Knowledge Base",
      metric: `${stats.topics} Active ${stats.topics === 1 ? "Guide" : "Guides"}`,
      description: "Modular engineering knowledge organized in one searchable hub.",
      to: featuredTopic ? `${ROUTES.STUDY_DOCS}/${featuredTopic.id}` : ROUTES.STUDY_DOCS,
    },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <a href="#learning-hub-main" className="skip-link">
        Skip to main content
      </a>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-lg">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to={ROUTES.HOME}
            className="flex items-center gap-2.5 group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 rounded-lg"
          >
            <div className="w-9 h-9 bg-gradient-to-br from-teal-500 to-cyan-600 rounded-xl flex items-center justify-center shadow-md shadow-teal-500/20">
              <span className="text-white font-bold text-lg">B</span>
            </div>
            <span className="text-lg font-bold bg-gradient-to-r from-teal-400 to-cyan-400 bg-clip-text text-transparent">
              bijuCorp
            </span>
          </Link>

          <nav aria-label="Learning Hub" className="flex items-center gap-2 sm:gap-5 text-sm">
            <Link
              to={ROUTES.STUDY_DOCS}
              aria-current="page"
              className="px-3 py-1.5 rounded-lg bg-teal-500/15 text-teal-300 border border-teal-500/30 font-medium"
            >
              Learning Hub
            </Link>
            <Link
              to={ROUTES.PROJECTS}
              className="px-3 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-900 transition-colors font-medium hidden sm:inline-flex"
            >
              Projects
            </Link>
            <Link
              to={ROUTES.HOME}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white hover:border-teal-500/50 transition-colors font-medium"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Home</span>
            </Link>
          </nav>
        </div>
      </header>

      <main id="learning-hub-main" tabIndex={-1} className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 md:py-14">
        {/* Hero Banner */}
        <section className="relative rounded-3xl border border-slate-800 bg-slate-900/50 backdrop-blur-xl p-7 sm:p-10 md:p-12 overflow-hidden mb-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 bg-teal-500/10 rounded-full blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 bg-cyan-500/10 rounded-full blur-3xl"
          />

          <div className="relative z-10 text-center max-w-3xl mx-auto">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 bg-teal-500/10 text-teal-300 rounded-full text-xs sm:text-sm font-semibold mb-5 border border-teal-500/30">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Knowledge Base &bull; Active
            </span>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-4 bg-gradient-to-r from-teal-400 via-cyan-300 to-teal-300 bg-clip-text text-transparent min-h-[3rem] md:min-h-[3.5rem]">
              <span>Welcome to {text}</span>
              <span aria-hidden="true" className="animate-pulse text-teal-400">
                |
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-400 mb-8 leading-relaxed">
              Your dedicated space for mastering core engineering concepts, under-the-hood internals,
              concise revision notes, and high-signal interview questions.
            </p>

            {/* Search & Category Filter */}
            <div className="max-w-xl mx-auto">
              <label htmlFor="learning-search" className="sr-only">
                Search learning topics, concepts, or tags
              </label>
              <div className="relative">
                <Search
                  className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="learning-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search topics, stack vs heap, garbage collection, pymalloc..."
                  className="w-full pl-12 pr-10 py-3 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search query"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div
                className="flex flex-wrap items-center justify-center gap-2 mt-4"
                role="group"
                aria-label="Filter topics by category"
              >
                {LEARNING_CATEGORIES.map((category) => {
                  const active = selectedCategory === category
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      aria-pressed={active}
                      className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-colors ${
                        active
                          ? "bg-teal-500/20 text-teal-300 border-teal-400/60"
                          : "bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                      }`}
                    >
                      {category}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Topics Grid */}
        <section aria-labelledby="topics-heading" className="mb-14">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
            <div>
              <h2 id="topics-heading" className="text-2xl sm:text-3xl font-bold text-slate-100">
                Study Guides
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Deep-dive guides structured with visuals, code snippets, and interview prep.
              </p>
            </div>
            <p aria-live="polite" className="text-xs sm:text-sm text-slate-400">
              Showing {filteredTopics.length} of {LEARNING_TOPICS.length}{" "}
              {LEARNING_TOPICS.length === 1 ? "topic" : "topics"}
            </p>
          </div>

          {filteredTopics.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
              <p className="text-slate-300 font-semibold mb-2">No matching topics found</p>
              <p className="text-sm text-slate-400 mb-5">
                Try clearing your search or switching back to all categories.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("")
                  setSelectedCategory("All")
                }}
                className="px-4 py-2 rounded-xl bg-teal-500/20 border border-teal-500/40 text-teal-300 text-sm font-semibold hover:bg-teal-500/30 transition-colors"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredTopics.map((topic) => (
                <article
                  key={topic.id}
                  className="group rounded-2xl border border-slate-800 bg-slate-900/60 hover:border-teal-500/50 transition-all duration-200 p-6 sm:p-7 flex flex-col shadow-lg hover:shadow-teal-500/10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-teal-500/15 text-teal-300 border border-teal-500/30">
                        <span aria-hidden="true">{topic.emoji}</span>
                        <span>{topic.category}</span>
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
                        {topic.difficulty}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {topic.readTime}
                    </span>
                  </div>

                  <h3 className="text-xl sm:text-2xl font-bold text-slate-100 mb-2.5 group-hover:text-teal-300 transition-colors">
                    <Link
                      to={`${ROUTES.STUDY_DOCS}/${topic.id}`}
                      className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 rounded"
                    >
                      {topic.title}
                    </Link>
                  </h3>

                  <p className="text-sm sm:text-base text-slate-400 leading-relaxed mb-5">
                    {topic.summary}
                  </p>

                  {/* Key points preview */}
                  <ul className="space-y-2 mb-6 flex-grow">
                    {topic.highlights.map((point, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-300">
                        <Layers
                          className="w-4 h-4 text-teal-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1.5 mb-6">
                    {topic.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-md bg-slate-950 text-slate-400 border border-slate-800 text-xs"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {/* Card Actions */}
                  <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                    <Link
                      to={`${ROUTES.STUDY_DOCS}/${topic.id}`}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-600 text-slate-950 font-semibold text-sm hover:from-teal-400 hover:to-cyan-500 transition-all shadow-md shadow-teal-500/20"
                    >
                      <span>Read Full Guide</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>

                    {topic.interviewQuestions?.length > 0 && (
                      <Link
                        to={`${ROUTES.STUDY_DOCS}/${topic.id}#interview-qa`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-950/60 text-slate-300 hover:text-teal-300 hover:border-teal-500/40 text-xs font-medium transition-colors"
                      >
                        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{topic.interviewQuestions.length} Interview Q&amp;As</span>
                      </Link>
                    )}
                  </div>
                </article>
              ))}

              {/* Coming Next Card to signal extensibility */}
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/25 p-6 sm:p-7 flex flex-col justify-center items-start">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-400 border border-slate-700 mb-4">
                  Growing Hub
                </span>
                <h3 className="text-xl font-bold text-slate-200 mb-2">
                  More Topics Coming Next
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed mb-5">
                  The Learning Hub is modular — new guides on Python Internals (GIL, Decorators,
                  AsyncIO), System Design, Databases, and Interview Prep can be added directly into
                  the knowledge base.
                </p>
                <div className="flex flex-wrap gap-2">
                  {["Python GIL & Concurrency", "Decorators & Closures", "System Design", "SQL Internals"].map(
                    (upcoming) => (
                      <span
                        key={upcoming}
                        className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800 text-xs text-slate-500"
                      >
                        {upcoming}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Learning Pillars */}
        <section aria-labelledby="pillars-heading">
          <h2 id="pillars-heading" className="text-xl font-bold text-slate-200 mb-5">
            Inside bijuCorp Learning Hub
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {pillars.map((pillar) => (
              <Link
                key={pillar.title}
                to={pillar.to}
                className="p-5 bg-slate-900/50 rounded-2xl border border-slate-800 hover:border-teal-500/40 hover:bg-slate-900/80 transition-all flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                    {pillar.icon}
                  </div>
                  <span className="text-[11px] font-medium text-teal-400">{pillar.metric}</span>
                </div>
                <div>
                  <h3 className="font-bold text-slate-200 mb-1">{pillar.title}</h3>
                  <p className="text-slate-400 text-xs leading-relaxed">{pillar.description}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
