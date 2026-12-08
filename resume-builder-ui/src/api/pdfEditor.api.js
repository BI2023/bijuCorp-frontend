import axiosInstance from "./axiosInstance"
import { API_ENDPOINTS } from "../utils/constants"

async function parseApiError(err, fallbackMessage = "Request failed") {
  if (err?.response?.data instanceof Blob) {
    try {
      const text = await err.response.data.text()
      const json = JSON.parse(text)
      if (json?.error) {
        const parsed = new Error(json.error)
        parsed.code = json.code
        return parsed
      }
    } catch {
      // Response blob was not JSON
    }
  } else if (err?.response?.data?.error) {
    const parsed = new Error(err.response.data.error)
    parsed.code = err.response.data.code
    return parsed
  }
  return new Error(err?.message || fallbackMessage)
}

function extractFilename(disposition, fallbackName) {
  if (!disposition) return fallbackName
  const match = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/)
  if (match) {
    try {
      return decodeURIComponent(match[1] || match[2])
    } catch {
      return match[1] || match[2]
    }
  }
  return fallbackName
}

export const pdfEditorAPI = {
  // Fetch list of built-in sample documents from backend
  getSamples: async () => {
    try {
      const response = await axiosInstance.get(API_ENDPOINTS.PDF_EDITOR.SAMPLES)
      return response.data
    } catch (err) {
      throw await parseApiError(err, "Failed to fetch sample documents")
    }
  },

  // Generate & open a sample PDF session on the backend
  loadSample: async (sampleId) => {
    try {
      const response = await axiosInstance.post(`${API_ENDPOINTS.PDF_EDITOR.SAMPLES}${sampleId}/`)
      return response.data
    } catch (err) {
      throw await parseApiError(err, "Failed to load sample PDF")
    }
  },

  // Upload a PDF file to backend for parsing & rendering
  uploadPdf: async (file) => {
    try {
      const formData = new FormData()
      formData.append("file", file)
      const response = await axiosInstance.post(API_ENDPOINTS.PDF_EDITOR.UPLOAD, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      })
      return response.data
    } catch (err) {
      throw await parseApiError(err, "Failed to upload PDF")
    }
  },

  // Append a blank page to the backend PDF document
  addBlankPage: async (docId, { width = 612, height = 792 } = {}) => {
    try {
      const response = await axiosInstance.post(`${API_ENDPOINTS.PDF_EDITOR.DOCUMENTS}${docId}/pages/add/`, {
        width,
        height,
      })
      return response.data
    } catch (err) {
      throw await parseApiError(err, "Failed to add blank page")
    }
  },

  // Rotate a specific page on the backend PDF document
  rotatePage: async (docId, pageIndex, angle = 90) => {
    try {
      const response = await axiosInstance.post(
        `${API_ENDPOINTS.PDF_EDITOR.DOCUMENTS}${docId}/pages/${pageIndex}/rotate/`,
        { angle }
      )
      return response.data
    } catch (err) {
      throw await parseApiError(err, "Failed to rotate page")
    }
  },

  // Delete a page from the backend PDF document
  deletePage: async (docId, pageIndex) => {
    try {
      const response = await axiosInstance.delete(
        `${API_ENDPOINTS.PDF_EDITOR.DOCUMENTS}${docId}/pages/${pageIndex}/`
      )
      return response.data
    } catch (err) {
      throw await parseApiError(err, "Failed to delete page")
    }
  },

  // Compile in-place text edits & annotations on the backend and return the resulting PDF Blob
  exportPdf: async (
    docId,
    annotations,
    filename = "document.pdf",
    { disposition = "attachment", textEdits = {} } = {}
  ) => {
    try {
      const response = await axiosInstance.post(
        `${API_ENDPOINTS.PDF_EDITOR.DOCUMENTS}${docId}/export/`,
        { text_edits: textEdits, annotations, filename, disposition },
        { responseType: "blob" }
      )

      const fallbackName = `${(filename || "document").replace(/\.[^/.]+$/, "")}_edited.pdf`
      const resolvedFilename = extractFilename(response.headers["content-disposition"], fallbackName)
      const blob = new Blob([response.data], { type: "application/pdf" })

      return { blob, filename: resolvedFilename }
    } catch (err) {
      throw await parseApiError(err, "Failed to export edited PDF")
    }
  },

  // Compile edited PDF on backend and trigger browser download
  downloadEditedPdf: async (docId, annotations, filename = "document.pdf", { textEdits = {} } = {}) => {
    const { blob, filename: resolvedFilename } = await pdfEditorAPI.exportPdf(docId, annotations, filename, {
      disposition: "attachment",
      textEdits,
    })
    const downloadUrl = window.URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = downloadUrl
    link.download = resolvedFilename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(downloadUrl)
    return { success: true, filename: resolvedFilename }
  },

  // Compile Doc Mode rich-text HTML into a vector PDF on the backend
  exportDocPdf: async (
    docId,
    html,
    filename = "document.pdf",
    { pageWidth = 612, pageHeight = 792, disposition = "attachment" } = {}
  ) => {
    try {
      const url = docId
        ? `${API_ENDPOINTS.PDF_EDITOR.DOCUMENTS}${docId}/export-doc/`
        : API_ENDPOINTS.PDF_EDITOR.EXPORT_DOC
      const response = await axiosInstance.post(
        url,
        {
          html,
          filename,
          page_width: pageWidth,
          page_height: pageHeight,
          disposition,
        },
        { responseType: "blob" }
      )

      const fallbackName = `${(filename || "document").replace(/\.[^/.]+$/, "")}_edited.pdf`
      const resolvedFilename = extractFilename(response.headers["content-disposition"], fallbackName)
      const blob = new Blob([response.data], { type: "application/pdf" })
      return { blob, filename: resolvedFilename }
    } catch (err) {
      throw await parseApiError(err, "Failed to compile edited document to PDF")
    }
  },

  // Compile Doc Mode HTML on backend and trigger browser download
  downloadEditedDocPdf: async (docId, html, filename = "document.pdf", options = {}) => {
    const { blob, filename: resolvedFilename } = await pdfEditorAPI.exportDocPdf(docId, html, filename, {
      ...options,
      disposition: "attachment",
    })
    const downloadUrl = window.URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = downloadUrl
    link.download = resolvedFilename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(downloadUrl)
    return { success: true, filename: resolvedFilename }
  },

  // Sync Doc Mode edits into the active PDF session (for Layout & Sign mode)
  commitDocToPdf: async (docId, html, filename = "document.pdf", { pageWidth = 612, pageHeight = 792 } = {}) => {
    try {
      const response = await axiosInstance.post(
        `${API_ENDPOINTS.PDF_EDITOR.DOCUMENTS}${docId}/commit-doc/`,
        {
          html,
          filename,
          page_width: pageWidth,
          page_height: pageHeight,
        }
      )
      return response.data
    } catch (err) {
      throw await parseApiError(err, "Failed to sync document changes to PDF layout")
    }
  },

  // Clean up temporary backend PDF session (best-effort)
  deleteSession: async (docId) => {
    if (!docId) return
    try {
      await axiosInstance.delete(`${API_ENDPOINTS.PDF_EDITOR.DOCUMENTS}${docId}/`)
    } catch {
      // Ignore cleanup failures
    }
  },
}
