export const API_ENDPOINTS = {
  AUTH: {
    REGISTER: "/auth/register/",
    LOGIN: "/auth/login/",
    LOGOUT: "/auth/logout/",
    USER: "/auth/user/",
  },
  WALLET: {
    BALANCE: "/wallet/balance/",
    ADD_MONEY: "/wallet/add-money/",
    TRANSACTIONS: "/wallet/transactions/",
  },
  RESUME: {
    LIST: "/resumes/",
    TEMPLATES: "/resumes/templates/",
  },
  YOUTUBE: {
    INFO: "/youtube/info/",
    DOWNLOAD: "/youtube/download/",
  },
  PDF_EDITOR: {
    SAMPLES: "/pdf-editor/samples/",
    UPLOAD: "/pdf-editor/upload/",
    DOCUMENTS: "/pdf-editor/documents/",
    EXPORT_DOC: "/pdf-editor/export-doc/",
  },
}

export const RESUME_TEMPLATES = {
  CLASSIC: "classic",
  MODERN: "modern",
  MINIMAL: "minimal",
  PROFESSIONAL: "professional",
  EXECUTIVE: "executive",
  TECH: "tech",
}

export const PDF_GENERATION_COST = 10 // Cost in credits

export const ROUTES = {
  HOME: "/",
  LOGIN: "/login",
  REGISTER: "/register",
  DASHBOARD: "/dashboard",
  RESUME_BUILDER: "/dashboard/resume-builder",
  MY_RESUMES: "/dashboard/my-resumes",
  WALLET: "/dashboard/wallet",
  TRANSACTIONS: "/dashboard/transactions",
  STUDY_DOCS: "/study-docs",
  PROJECTS: "/projects",
  YOUTUBE_DOWNLOADER: "/youtube-downloader",
  PDF_EDITOR: "/pdf-editor",
}
