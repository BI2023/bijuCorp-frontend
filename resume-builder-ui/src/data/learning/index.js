// Auto-import all learning topic files in the current directory
const learningFiles = import.meta.glob("./*.js", { eager: true })

export const LEARNING_TOPICS = Object.entries(learningFiles)
  .filter(([path]) => !path.includes("index.js"))
  .map(([, module]) => module.default)
  .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))

export const LEARNING_CATEGORIES = [
  "All",
  ...Array.from(new Set(LEARNING_TOPICS.map((topic) => topic.category))),
]
