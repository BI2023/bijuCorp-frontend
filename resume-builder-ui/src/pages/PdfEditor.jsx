"use client"

import { useState, useEffect, useRef } from "react"
import Navbar from "../components/layout/Navbar"
import Footer from "../components/layout/Footer"
import { pdfEditorAPI } from "../api/pdfEditor.api"
import {
  FileText,
  FileEdit,
  Type,
  Pencil,
  Highlighter,
  Eraser,
  Square,
  Circle,
  Image as ImageIcon,
  PenTool,
  Undo,
  Redo,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Trash2,
  Download,
  Upload,
  Plus,
  Check,
  X,
  Printer,
  Calendar,
  Sparkles,
  Move,
  Lock,
  AlertCircle,
  Loader2,
  RotateCcw,
  FilePlus2,
} from "lucide-react"

const FALLBACK_SAMPLES = [
  { id: "offer-letter", title: "Job_Offer_Letter.pdf", pages: 1 },
  { id: "consulting-agreement", title: "Consulting_Services_Agreement.pdf", pages: 1 },
  { id: "blank-doc", title: "Untitled_Document.pdf", pages: 1 },
]

const DEFAULT_PAGE_WIDTH = 612
const DEFAULT_PAGE_HEIGHT = 792

function fontFamilyToCss(family) {
  if (family === "serif") return "Georgia, 'Times New Roman', Times, serif"
  if (family === "monospace") return "'Courier New', Courier, monospace"
  return "Arial, Helvetica, sans-serif"
}

function hydrateTextBlocks(pagesList) {
  const byPage = {}
  ;(pagesList || []).forEach((p, idx) => {
    byPage[idx] = (p.text_blocks || []).map((b) => ({
      ...b,
      deleted: false,
      _origText: b.text,
      _origFontSize: b.fontSize,
      _origFontFamily: b.fontFamily,
      _origBold: b.bold,
      _origItalic: b.italic,
      _origColor: b.color,
    }))
  })
  return byPage
}

function isBlockModified(b) {
  return (
    Boolean(b.deleted) ||
    b.text !== b._origText ||
    b.fontSize !== b._origFontSize ||
    b.fontFamily !== b._origFontFamily ||
    b.bold !== b._origBold ||
    b.italic !== b._origItalic ||
    b.color !== b._origColor
  )
}

function buildModifiedTextEditsPayload(textBlocksByPage) {
  const payload = {}
  Object.entries(textBlocksByPage || {}).forEach(([pageIdx, blocks]) => {
    const modified = (blocks || []).filter(isBlockModified).map((b) => ({
      orig_bbox: b.orig_bbox,
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
      baseline_y: b.baseline_y,
      text: b.text,
      fontSize: b.fontSize,
      fontFamily: b.fontFamily,
      bold: b.bold,
      italic: b.italic,
      color: b.color,
      lineHeight: b.lineHeight,
      multiline: b.multiline || (b.text || "").includes("\n"),
      deleted: Boolean(b.deleted) || !(b.text || "").trim(),
    }))
    if (modified.length > 0) {
      payload[pageIdx] = modified
    }
  })
  return payload
}

function rotatePageAnnotationsCW(pageAnns, oldHeight) {
  return (pageAnns || []).map((ann) => {
    if (ann.type === "draw" && Array.isArray(ann.points)) {
      return {
        ...ann,
        points: ann.points.map((pt) => ({
          x: Math.round(oldHeight - pt.y),
          y: Math.round(pt.x),
        })),
      }
    }
    if (ann.type === "text" || ann.type === "stamp") {
      return {
        ...ann,
        x: Math.max(10, Math.round(oldHeight - ann.y)),
        y: Math.max(20, Math.round(ann.x)),
      }
    }
    const w = ann.width || 100
    const h = ann.height || 40
    return {
      ...ann,
      x: Math.max(0, Math.round(oldHeight - ann.y - h)),
      y: Math.max(0, Math.round(ann.x)),
      width: h,
      height: w,
    }
  })
}

// Auto-growing inline textarea positioned directly on top of the PDF text block
function InlinePdfTextEditor({
  block,
  pageWidth,
  isFocused,
  onFocus,
  onChange,
  onBlur,
  onReset,
  onDelete,
}) {
  const textareaRef = useRef(null)
  const modified = isBlockModified(block)
  const activeVisual = isFocused || modified

  useEffect(() => {
    if (isFocused && textareaRef.current) {
      textareaRef.current.focus()
    }
  }, [isFocused])

  useEffect(() => {
    if (textareaRef.current && activeVisual) {
      textareaRef.current.style.height = "auto"
      textareaRef.current.style.height = `${Math.max(block.height, textareaRef.current.scrollHeight)}px`
    }
  }, [block.text, block.fontSize, block.bold, block.italic, block.fontFamily, block.height, activeVisual])

  const [ox0, oy0, ox1, oy1] = block.orig_bbox || [block.x, block.y, block.x + block.width, block.y + block.height]
  const origW = Math.max(10, ox1 - ox0)
  const origH = Math.max(10, oy1 - oy0)

  // If the user deleted this block, seamlessly cover ONLY the old text with the sampled background color
  if (block.deleted) {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation()
          onFocus()
        }}
        style={{
          left: ox0 - 1,
          top: oy0 - 0.5,
          width: origW + 2,
          height: origH + 1,
          backgroundColor: block.bgColor || "#ffffff",
        }}
        className={`absolute pointer-events-auto cursor-pointer ${
          isFocused ? "ring-2 ring-teal-500 ring-dashed" : "hover:ring-1 hover:ring-teal-400/60"
        }`}
        title="Deleted text (click to restore)"
      >
        {isFocused && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onReset()
            }}
            className="absolute -top-6 left-0 px-2 py-0.5 bg-teal-600 text-white rounded text-[10px] font-bold shadow whitespace-nowrap flex items-center gap-1"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>Restore text</span>
          </button>
        )}
      </div>
    )
  }

  // Unedited & unfocused -> completely transparent hit-target showing 100% original crisp PDF text underneath
  if (!activeVisual) {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation()
          onFocus()
        }}
        style={{
          left: ox0 - 1,
          top: oy0 - 1,
          width: origW + 2,
          height: origH + 2,
        }}
        className="absolute pointer-events-auto cursor-text rounded-[2px] transition-colors hover:bg-teal-500/10 hover:outline hover:outline-1 hover:outline-dashed hover:outline-teal-500/80"
        title="Click to edit text"
      />
    )
  }

  // Dynamic width expansion so typing longer text never clips
  const longestLineChars = Math.max(
    1,
    ...(block.text || "").split("\n").map((ln) => ln.length)
  )
  const estimatedTextWidth = longestLineChars * (block.fontSize || 12) * 0.62 + 16
  const maxAvailWidth = Math.max(origW + 8, pageWidth - block.x - 16)
  const boxWidth = block.multiline
    ? Math.min(maxAvailWidth, Math.max(origW + 8, 120))
    : Math.min(maxAvailWidth, Math.max(origW + 10, estimatedTextWidth))

  return (
    <>
      {/* Exact sampled background patch covering original PDF glyphs underneath */}
      <div
        style={{
          left: ox0 - 1.5,
          top: oy0 - 1,
          width: origW + 3,
          height: origH + 2,
          backgroundColor: block.bgColor || "#ffffff",
        }}
        className="absolute pointer-events-none"
      />

      {/* Live editable inline textarea matching original PDF typography */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          left: block.x,
          top: block.y - 1,
          width: boxWidth,
          minHeight: origH + 2,
          zIndex: isFocused ? 30 : 12,
        }}
        className={`absolute pointer-events-auto ${
          isFocused
            ? "ring-2 ring-teal-500 rounded-[2px] shadow-sm"
            : "hover:ring-1 hover:ring-teal-400/80 hover:ring-dashed rounded-[2px]"
        }`}
      >
        <textarea
          ref={textareaRef}
          value={block.text}
          rows={1}
          onFocus={onFocus}
          onBlur={onBlur}
          onChange={(e) => onChange(e.target.value)}
          style={{
            width: "100%",
            minHeight: origH,
            fontSize: `${block.fontSize}px`,
            fontFamily: fontFamilyToCss(block.fontFamily),
            fontWeight: block.bold ? 700 : 400,
            fontStyle: block.italic ? "italic" : "normal",
            color: block.color || "#000000",
            lineHeight: block.lineHeight || 1.25,
            backgroundColor: isFocused || block.text.length > (block._origText || "").length ? block.bgColor || "#ffffff" : "transparent",
            padding: "0px 1px",
            margin: 0,
          }}
          className="block border-0 outline-none resize-none overflow-hidden bg-transparent"
        />

        {isFocused && (
          <div className="absolute -top-6 right-0 flex items-center gap-1 z-40">
            {modified && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation()
                  onReset()
                }}
                className="px-1.5 py-0.5 bg-slate-700 hover:bg-slate-800 text-white rounded text-[10px] font-bold shadow flex items-center gap-0.5"
                title="Reset to original PDF text"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              className="w-5 h-5 bg-red-600 hover:bg-red-700 text-white rounded flex items-center justify-center shadow"
              title="Delete this text from PDF"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </>
  )
}

export default function PdfEditor() {
  // Core document session state
  const [docId, setDocId] = useState(null)
  const [docName, setDocName] = useState("")
  const [pages, setPages] = useState([]) // Array<{ index, width, height, image, text_blocks }>
  const [currentPageIndex, setCurrentPageIndex] = useState(0)

  // In-place editable PDF text blocks (keyed by pageIndex)
  const [textBlocksByPage, setTextBlocksByPage] = useState({})
  const [selectedTextBlock, setSelectedTextBlock] = useState(null) // { pageIndex, blockId } | null

  // Overlay annotations (new text, whiteout, highlight, draw, shapes, stamps, signatures, images)
  const [annotations, setAnnotations] = useState({}) // { [pageIndex]: Array<Annotation> }
  const [selectedAnnotation, setSelectedAnnotation] = useState(null) // { pageIndex, id } | null

  // Unified Undo / Redo history for both textBlocksByPage and annotations
  const [history, setHistory] = useState([])
  const [redoList, setRedoList] = useState([])

  // Default tool is "edit": immediately click any text on the PDF to edit in place like a doc!
  const [activeTool, setActiveTool] = useState("edit") // 'edit' | 'text' | 'select' | 'draw' | 'highlight' | 'whiteout' | 'shape'
  const [zoom, setZoom] = useState(1.15)

  // Async / Backend status states
  const [samples, setSamples] = useState(FALLBACK_SAMPLES)
  const [isLoadingDoc, setIsLoadingDoc] = useState(false)
  const [isPageUpdating, setIsPageUpdating] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)
  const [exportSuccess, setExportSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState("")
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  // New-annotation default tool settings
  const [textColor, setTextColor] = useState("#000000")
  const [fontSize, setFontSize] = useState(14)
  const [fontFamily, setFontFamily] = useState("sans-serif")
  const [isBold, setIsBold] = useState(false)
  const [isItalic, setIsItalic] = useState(false)
  const [isTextWhiteoutBg, setIsTextWhiteoutBg] = useState(false)
  const [penColor, setPenColor] = useState("#dc2626")
  const [penSize, setPenSize] = useState(3)
  const [whiteoutColor] = useState("#ffffff")
  const [highlightColor] = useState("rgba(250, 204, 21, 0.45)")
  const [selectedShape, setSelectedShape] = useState("rectangle")
  const [shapeStrokeColor, setShapeStrokeColor] = useState("#0f766e")
  const [shapeFillColor, setShapeFillColor] = useState("transparent")

  // Freehand drawing state
  const [drawingPageIndex, setDrawingPageIndex] = useState(null)
  const [currentPath, setCurrentPath] = useState([])

  // Dragging & Resizing state for overlay annotations
  const [draggingAnn, setDraggingAnn] = useState(null) // { pageIndex, id }
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  const [resizingAnn, setResizingAnn] = useState(null) // { pageIndex, id }
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 })

  // Signature Modal state
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false)
  const [sigMode, setSigMode] = useState("draw") // 'draw' | 'type'
  const [typedSigText, setTypedSigText] = useState("Alex Morgan")
  const [typedSigFont] = useState("cursive")
  const sigCanvasRef = useRef(null)
  const [isSigDrawing, setIsSigDrawing] = useState(false)

  // Refs
  const pageRefs = useRef({})
  const drawCanvasRefs = useRef({})
  const fileInputRef = useRef(null)
  const imageUploadRef = useRef(null)

  const currentPage = pages[currentPageIndex] || null
  const isDocOpen = Boolean(docId) && pages.length > 0

  // Fetch available sample templates from backend on mount
  useEffect(() => {
    let mounted = true
    pdfEditorAPI
      .getSamples()
      .then((res) => {
        if (mounted && res?.success && Array.isArray(res.samples) && res.samples.length > 0) {
          setSamples(res.samples)
        }
      })
      .catch(() => {
        // Keep fallback sample list
      })
    return () => {
      mounted = false
    }
  }, [])

  // Keyboard shortcuts for Undo / Redo / Delete selected annotation (when not typing inside input/textarea)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase()
      if (tag === "input" || tag === "textarea") return

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault()
        if (e.shiftKey) {
          handleRedo()
        } else {
          handleUndo()
        }
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedAnnotation) {
        e.preventDefault()
        deleteAnnotation(selectedAnnotation.pageIndex, selectedAnnotation.id)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  })

  // Snapshot current state for Undo
  const pushUndoSnapshot = () => {
    setHistory((prev) => [...prev.slice(-25), { textBlocksByPage, annotations }])
    setRedoList([])
  }

  const handleUndo = () => {
    if (history.length === 0) return
    const prev = history[history.length - 1]
    setRedoList((r) => [{ textBlocksByPage, annotations }, ...r])
    setTextBlocksByPage(prev.textBlocksByPage)
    setAnnotations(prev.annotations)
    setHistory((h) => h.slice(0, -1))
  }

  const handleRedo = () => {
    if (redoList.length === 0) return
    const next = redoList[0]
    setHistory((h) => [...h, { textBlocksByPage, annotations }])
    setTextBlocksByPage(next.textBlocksByPage)
    setAnnotations(next.annotations)
    setRedoList((r) => r.slice(1))
  }

  // Apply loaded backend document -> opens immediately in exact-layout In-Place Edit mode
  const applyLoadedDocument = (data) => {
    const previousDocId = docId
    const loadedPages = data.pages || []

    setDocId(data.doc_id)
    setDocName(data.filename || "document.pdf")
    setPages(loadedPages)
    setTextBlocksByPage(hydrateTextBlocks(loadedPages))
    setCurrentPageIndex(0)
    setAnnotations({})
    setHistory([])
    setRedoList([])
    setSelectedTextBlock(null)
    setSelectedAnnotation(null)
    setActiveTool("edit")
    setErrorMessage("")

    if (previousDocId && previousDocId !== data.doc_id) {
      pdfEditorAPI.deleteSession(previousDocId)
    }
  }

  // -------------------------------------------------------------------------
  // Upload & Sample Loading
  // -------------------------------------------------------------------------

  const handleLoadSample = async (sampleDoc) => {
    setIsLoadingDoc(true)
    setErrorMessage("")
    try {
      const data = await pdfEditorAPI.loadSample(sampleDoc.id)
      applyLoadedDocument(data)
    } catch (err) {
      setErrorMessage(err.message || "Failed to load sample document.")
    } finally {
      setIsLoadingDoc(false)
    }
  }

  const processUploadedFile = async (file) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      setErrorMessage("Please choose a valid PDF (.pdf) file.")
      return
    }

    setIsLoadingDoc(true)
    setErrorMessage("")
    try {
      const data = await pdfEditorAPI.uploadPdf(file)
      applyLoadedDocument(data)
    } catch (err) {
      setErrorMessage(err.message || "Failed to upload PDF.")
    } finally {
      setIsLoadingDoc(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    }
  }

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    await processUploadedFile(file)
  }

  const handleDropFile = async (e) => {
    e.preventDefault()
    setIsDraggingFile(false)
    const file = e.dataTransfer?.files?.[0]
    await processUploadedFile(file)
  }

  // -------------------------------------------------------------------------
  // In-Place PDF Text Block Editing Helpers
  // -------------------------------------------------------------------------

  const updateTextBlock = (pageIdx, blockId, updates, { recordUndo = true } = {}) => {
    if (recordUndo) {
      pushUndoSnapshot()
    }
    setTextBlocksByPage((prev) => ({
      ...prev,
      [pageIdx]: (prev[pageIdx] || []).map((b) => (b.id === blockId ? { ...b, ...updates } : b)),
    }))
  }

  const resetTextBlock = (pageIdx, blockId) => {
    pushUndoSnapshot()
    setTextBlocksByPage((prev) => ({
      ...prev,
      [pageIdx]: (prev[pageIdx] || []).map((b) =>
        b.id === blockId
          ? {
              ...b,
              text: b._origText,
              fontSize: b._origFontSize,
              fontFamily: b._origFontFamily,
              bold: b._origBold,
              italic: b._origItalic,
              color: b._origColor,
              deleted: false,
            }
          : b
      ),
    }))
  }

  const deleteTextBlock = (pageIdx, blockId) => {
    pushUndoSnapshot()
    setTextBlocksByPage((prev) => ({
      ...prev,
      [pageIdx]: (prev[pageIdx] || []).map((b) => (b.id === blockId ? { ...b, deleted: true } : b)),
    }))
    setSelectedTextBlock(null)
  }

  // -------------------------------------------------------------------------
  // Page Management (Backend)
  // -------------------------------------------------------------------------

  const scrollToPage = (idx) => {
    setCurrentPageIndex(idx)
    const el = pageRefs.current[idx]
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }

  const handleAddBlankPage = async () => {
    if (!docId || isPageUpdating) return
    setIsPageUpdating(true)
    setErrorMessage("")
    try {
      const w = currentPage?.width || DEFAULT_PAGE_WIDTH
      const h = currentPage?.height || DEFAULT_PAGE_HEIGHT
      const data = await pdfEditorAPI.addBlankPage(docId, { width: w, height: h })
      const newIdx = pages.length
      setPages((prev) => [...prev, data.page])
      setTextBlocksByPage((prev) => ({ ...prev, [newIdx]: [] }))
      setCurrentPageIndex(newIdx)
      setTimeout(() => scrollToPage(newIdx), 80)
    } catch (err) {
      setErrorMessage(err.message || "Failed to add blank page.")
    } finally {
      setIsPageUpdating(false)
    }
  }

  const handleDeleteCurrentPage = async () => {
    if (!docId || pages.length <= 1 || isPageUpdating) return
    const targetIdx = currentPageIndex
    setIsPageUpdating(true)
    setErrorMessage("")
    try {
      await pdfEditorAPI.deletePage(docId, targetIdx)
      const newPages = pages
        .filter((_, i) => i !== targetIdx)
        .map((p, i) => ({ ...p, index: i }))

      const reindexMap = (mapObj) => {
        const next = {}
        Object.entries(mapObj).forEach(([key, val]) => {
          const idx = Number(key)
          if (idx < targetIdx) next[idx] = val
          else if (idx > targetIdx) next[idx - 1] = val
        })
        return next
      }

      setPages(newPages)
      setTextBlocksByPage((prev) => reindexMap(prev))
      setAnnotations((prev) => reindexMap(prev))
      setHistory([])
      setRedoList([])
      setSelectedTextBlock(null)
      setSelectedAnnotation(null)
      setCurrentPageIndex(Math.max(0, targetIdx - 1))
    } catch (err) {
      setErrorMessage(err.message || "Failed to delete page.")
    } finally {
      setIsPageUpdating(false)
    }
  }

  const handleRotatePage = async () => {
    if (!docId || !currentPage || isPageUpdating) return
    const targetIdx = currentPageIndex
    const oldHeight = currentPage.height
    setIsPageUpdating(true)
    setErrorMessage("")
    try {
      const data = await pdfEditorAPI.rotatePage(docId, targetIdx, 90)
      const updatedPages = [...pages]
      updatedPages[targetIdx] = data.page
      setPages(updatedPages)

      // Refresh text_blocks for the rotated page from backend
      const hydratedRotated = hydrateTextBlocks([data.page])[0] || []
      setTextBlocksByPage((prev) => ({ ...prev, [targetIdx]: hydratedRotated }))

      if (annotations[targetIdx]?.length) {
        const rotatedAnns = rotatePageAnnotationsCW(annotations[targetIdx], oldHeight)
        setAnnotations((prev) => ({ ...prev, [targetIdx]: rotatedAnns }))
      }
      setSelectedTextBlock(null)
      setSelectedAnnotation(null)
    } catch (err) {
      setErrorMessage(err.message || "Failed to rotate page.")
    } finally {
      setIsPageUpdating(false)
    }
  }

  // -------------------------------------------------------------------------
  // Overlay Annotations Helpers
  // -------------------------------------------------------------------------

  const addAnnotation = (pageIdx, annotation) => {
    const newId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    pushUndoSnapshot()
    setAnnotations((prev) => ({
      ...prev,
      [pageIdx]: [...(prev[pageIdx] || []), { ...annotation, id: newId }],
    }))
    if (annotation.type !== "draw") {
      setSelectedAnnotation({ pageIndex: pageIdx, id: newId })
      setSelectedTextBlock(null)
    }
  }

  const updateAnnotation = (pageIdx, id, updates, { skipHistory = false } = {}) => {
    if (!skipHistory) pushUndoSnapshot()
    setAnnotations((prev) => ({
      ...prev,
      [pageIdx]: (prev[pageIdx] || []).map((item) => (item.id === id ? { ...item, ...updates } : item)),
    }))
  }

  const deleteAnnotation = (pageIdx, id) => {
    pushUndoSnapshot()
    setAnnotations((prev) => ({
      ...prev,
      [pageIdx]: (prev[pageIdx] || []).filter((item) => item.id !== id),
    }))
    setSelectedAnnotation(null)
  }

  // Stage click on a specific page
  const handleStageClick = (e, pageIdx) => {
    setCurrentPageIndex(pageIdx)
    if (activeTool === "select" || activeTool === "edit") {
      setSelectedAnnotation(null)
      setSelectedTextBlock(null)
      return
    }
    if (activeTool === "draw") return

    const container = pageRefs.current[pageIdx]
    const rect = container?.getBoundingClientRect()
    if (!rect) return

    const x = Math.round((e.clientX - rect.left) / zoom)
    const y = Math.round((e.clientY - rect.top) / zoom)

    if (activeTool === "text") {
      addAnnotation(pageIdx, {
        type: "text",
        x: Math.max(10, x - 30),
        y: Math.max(20, y),
        text: "Type text here...",
        fontSize,
        fontFamily,
        color: textColor,
        bold: isBold,
        italic: isItalic,
        whiteoutBg: isTextWhiteoutBg,
        width: 180,
      })
      setActiveTool("select")
    } else if (activeTool === "whiteout") {
      addAnnotation(pageIdx, {
        type: "whiteout",
        x: Math.max(10, x - 60),
        y: Math.max(10, y - 12),
        width: 120,
        height: 24,
        color: whiteoutColor,
      })
      setActiveTool("select")
    } else if (activeTool === "highlight") {
      addAnnotation(pageIdx, {
        type: "highlight",
        x: Math.max(10, x - 80),
        y: Math.max(10, y - 10),
        width: 160,
        height: 20,
        color: highlightColor,
      })
      setActiveTool("select")
    } else if (activeTool === "shape") {
      addAnnotation(pageIdx, {
        type: "shape",
        shapeType: selectedShape,
        x: Math.max(10, x - 60),
        y: Math.max(10, y - 40),
        width: 120,
        height: 80,
        strokeColor: shapeStrokeColor,
        fillColor: shapeFillColor,
      })
      setActiveTool("select")
    }
  }

  // Double-clicking empty space in Edit Text mode drops a brand-new text box right there
  const handleStageDoubleClick = (e, pageIdx) => {
    if (activeTool !== "edit") return
    const container = pageRefs.current[pageIdx]
    const rect = container?.getBoundingClientRect()
    if (!rect) return
    const x = Math.round((e.clientX - rect.left) / zoom)
    const y = Math.round((e.clientY - rect.top) / zoom)

    addAnnotation(pageIdx, {
      type: "text",
      x: Math.max(10, x),
      y: Math.max(20, y),
      text: "New text",
      fontSize,
      fontFamily,
      color: textColor,
      bold: isBold,
      italic: isItalic,
      whiteoutBg: false,
      width: 160,
    })
  }

  // Freehand drawing handlers per page
  const handleDrawMouseDown = (e, pageIdx) => {
    if (activeTool !== "draw") return
    setCurrentPageIndex(pageIdx)
    setDrawingPageIndex(pageIdx)
    const rect = pageRefs.current[pageIdx]?.getBoundingClientRect()
    if (!rect) return
    const x = (e.clientX - rect.left) / zoom
    const y = (e.clientY - rect.top) / zoom
    setCurrentPath([{ x, y }])
  }

  const handleDrawMouseMove = (e, pageIdx) => {
    if (drawingPageIndex !== pageIdx || activeTool !== "draw") return
    const rect = pageRefs.current[pageIdx]?.getBoundingClientRect()
    if (!rect) return
    const x = (e.clientX - rect.left) / zoom
    const y = (e.clientY - rect.top) / zoom
    const nextPath = [...currentPath, { x, y }]
    setCurrentPath(nextPath)

    const canvas = drawCanvasRefs.current[pageIdx]
    if (canvas && nextPath.length > 1) {
      const ctx = canvas.getContext("2d")
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.strokeStyle = penColor
      ctx.lineWidth = penSize
      ctx.lineCap = "round"
      ctx.lineJoin = "round"
      ctx.beginPath()
      ctx.moveTo(nextPath[0].x, nextPath[0].y)
      for (let i = 1; i < nextPath.length; i++) {
        ctx.lineTo(nextPath[i].x, nextPath[i].y)
      }
      ctx.stroke()
    }
  }

  const handleDrawMouseUp = (pageIdx) => {
    if (drawingPageIndex !== pageIdx || activeTool !== "draw") return
    setDrawingPageIndex(null)
    if (currentPath.length > 1) {
      addAnnotation(pageIdx, {
        type: "draw",
        points: currentPath,
        color: penColor,
        size: penSize,
      })
    }
    setCurrentPath([])
    const canvas = drawCanvasRefs.current[pageIdx]
    if (canvas) {
      const ctx = canvas.getContext("2d")
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
  }

  // Dragging & resizing overlay annotations
  const handleAnnotationMouseDown = (e, pageIdx, id) => {
    if (activeTool !== "select" && activeTool !== "edit") return
    e.stopPropagation()
    setCurrentPageIndex(pageIdx)
    setSelectedAnnotation({ pageIndex: pageIdx, id })
    setSelectedTextBlock(null)
    setDraggingAnn({ pageIndex: pageIdx, id })
    pushUndoSnapshot()

    const ann = (annotations[pageIdx] || []).find((a) => a.id === id)
    if (!ann) return
    setDragOffset({
      x: e.clientX - ann.x * zoom,
      y: e.clientY - ann.y * zoom,
    })
  }

  const handleWorkspaceMouseMove = (e) => {
    if (draggingAnn) {
      const newX = Math.round((e.clientX - dragOffset.x) / zoom)
      const newY = Math.round((e.clientY - dragOffset.y) / zoom)
      updateAnnotation(draggingAnn.pageIndex, draggingAnn.id, { x: newX, y: newY }, { skipHistory: true })
    } else if (resizingAnn) {
      const deltaX = (e.clientX - resizeStart.x) / zoom
      const deltaY = (e.clientY - resizeStart.y) / zoom
      const newW = Math.max(30, Math.round(resizeStart.width + deltaX))
      const newH = Math.max(16, Math.round(resizeStart.height + deltaY))
      updateAnnotation(resizingAnn.pageIndex, resizingAnn.id, { width: newW, height: newH }, { skipHistory: true })
    }
  }

  const handleWorkspaceMouseUp = () => {
    if (draggingAnn) setDraggingAnn(null)
    if (resizingAnn) setResizingAnn(null)
  }

  const handleInsertImage = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      addAnnotation(currentPageIndex, {
        type: "image",
        x: 100,
        y: 100,
        width: 140,
        height: 100,
        dataUrl: event.target.result,
      })
      setActiveTool("select")
    }
    reader.readAsDataURL(file)
    if (imageUploadRef.current) imageUploadRef.current.value = ""
  }

  const handleInsertStamp = (label, color = "#dc2626") => {
    addAnnotation(currentPageIndex, {
      type: "stamp",
      x: 150,
      y: 150,
      label,
      color,
    })
    setActiveTool("select")
  }

  // Signature Modal handlers
  const handleSigMouseDown = (e) => {
    setIsSigDrawing(true)
    const canvas = sigCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const ctx = canvas.getContext("2d")
    ctx.strokeStyle = "#1e3a8a"
    ctx.lineWidth = 2.5
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.beginPath()
    ctx.moveTo((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY)
  }

  const handleSigMouseMove = (e) => {
    if (!isSigDrawing) return
    const canvas = sigCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const ctx = canvas.getContext("2d")
    ctx.lineTo((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY)
    ctx.stroke()
  }

  const handleSigMouseUp = () => setIsSigDrawing(false)

  const clearSigCanvas = () => {
    if (sigCanvasRef.current) {
      const ctx = sigCanvasRef.current.getContext("2d")
      ctx.clearRect(0, 0, sigCanvasRef.current.width, sigCanvasRef.current.height)
    }
  }

  const handleAdoptSignature = () => {
    let sigDataUrl = ""
    if (sigMode === "draw") {
      if (!sigCanvasRef.current) return
      sigDataUrl = sigCanvasRef.current.toDataURL("image/png")
    } else {
      const canvas = document.createElement("canvas")
      canvas.width = 360
      canvas.height = 110
      const ctx = canvas.getContext("2d")
      ctx.font = "italic 36px cursive"
      ctx.fillStyle = "#1e3a8a"
      ctx.fillText(typedSigText || "Signature", 20, 68)
      sigDataUrl = canvas.toDataURL("image/png")
    }

    const pgH = currentPage?.height || DEFAULT_PAGE_HEIGHT
    addAnnotation(currentPageIndex, {
      type: "signature",
      x: 80,
      y: Math.min(350, Math.max(60, Math.round(pgH - 160))),
      width: 180,
      height: 70,
      dataUrl: sigDataUrl,
    })
    setIsSignatureModalOpen(false)
    setActiveTool("select")
  }

  // -------------------------------------------------------------------------
  // Export & Print (Preserves 100% of Original PDF Layout & Design!)
  // -------------------------------------------------------------------------

  const handleDownloadPdf = async () => {
    if (!isDocOpen || isExporting) return
    setIsExporting(true)
    setErrorMessage("")
    try {
      const textEdits = buildModifiedTextEditsPayload(textBlocksByPage)
      await pdfEditorAPI.downloadEditedPdf(docId, annotations, docName, { textEdits })
      setExportSuccess(true)
      setTimeout(() => setExportSuccess(false), 4000)
    } catch (err) {
      setErrorMessage(err.message || "Failed to export edited PDF.")
    } finally {
      setIsExporting(false)
    }
  }

  const handlePrint = async () => {
    if (!isDocOpen || isPrinting) return
    setIsPrinting(true)
    setErrorMessage("")
    try {
      const textEdits = buildModifiedTextEditsPayload(textBlocksByPage)
      const { blob } = await pdfEditorAPI.exportPdf(docId, annotations, docName, {
        disposition: "inline",
        textEdits,
      })
      const blobUrl = window.URL.createObjectURL(blob)
      const printWindow = window.open(blobUrl, "_blank")
      if (printWindow) {
        printWindow.addEventListener(
          "load",
          () => {
            try {
              printWindow.focus()
              printWindow.print()
            } catch {
              // Native PDF viewer handles printing
            }
          },
          { once: true }
        )
      }
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000)
    } catch (err) {
      setErrorMessage(err.message || "Failed to prepare PDF for printing.")
    } finally {
      setIsPrinting(false)
    }
  }

  // Active selected block or annotation for context formatting bar
  const activeTextBlockObj = selectedTextBlock
    ? (textBlocksByPage[selectedTextBlock.pageIndex] || []).find((b) => b.id === selectedTextBlock.blockId) || null
    : null

  const activeAnnotationObj = selectedAnnotation
    ? (annotations[selectedAnnotation.pageIndex] || []).find((a) => a.id === selectedAnnotation.id) || null
    : null

  const showTextFormatBar =
    Boolean(activeTextBlockObj) ||
    activeTool === "text" ||
    activeAnnotationObj?.type === "text"

  const activeTextStyleSource = activeTextBlockObj || (activeAnnotationObj?.type === "text" ? activeAnnotationObj : null)

  const applyActiveTextStyle = (updates) => {
    if (activeTextBlockObj && selectedTextBlock) {
      updateTextBlock(selectedTextBlock.pageIndex, selectedTextBlock.blockId, updates)
    } else if (activeAnnotationObj?.type === "text" && selectedAnnotation) {
      updateAnnotation(selectedAnnotation.pageIndex, selectedAnnotation.id, updates)
    }
  }

  // Count total edits across all pages
  const totalTextEditsCount = Object.values(textBlocksByPage).reduce(
    (acc, blocks) => acc + (blocks || []).filter(isBlockModified).length,
    0
  )
  const totalAnnotationsCount = Object.values(annotations).reduce(
    (acc, list) => acc + (list || []).length,
    0
  )
  const totalExtractedBlocks = Object.values(textBlocksByPage).reduce(
    (acc, blocks) => acc + (blocks || []).length,
    0
  )

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Navbar />

      <main className="flex-1 flex flex-col">
        {/* Global Error Banner */}
        {errorMessage && (
          <div className="bg-red-50 border-b border-red-200 px-4 py-2.5 flex items-center justify-between gap-3 text-sm text-red-700 z-30">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage("")}
              className="p-1 rounded hover:bg-red-100 text-red-600"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {!isDocOpen ? (
          /* Empty / Upload View */
          <div className="max-w-4xl mx-auto w-full px-4 py-12 flex-1 flex flex-col justify-center">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-teal-50 text-teal-700 rounded-full text-sm font-semibold mb-3 border border-teal-200">
                <FileEdit className="w-4 h-4 text-teal-600" />
                <span>In-Place Online PDF Editor — Exact Layout Preserved</span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">
                Edit Any PDF Directly in Place
              </h1>
              <p className="text-lg text-gray-600 max-w-2xl mx-auto">
                Upload your PDF and click directly on any text to edit it like a doc—keeping your exact original
                design, colors, columns, logos, and layout 100% intact.
              </p>
            </div>

            {/* Dropzone Box */}
            <div
              onClick={() => !isLoadingDoc && fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setIsDraggingFile(true)
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDropFile}
              className={`bg-white rounded-3xl border-2 border-dashed shadow-xl p-10 text-center cursor-pointer transition-all hover:shadow-2xl group relative overflow-hidden ${
                isDraggingFile
                  ? "border-teal-600 bg-teal-50/40 scale-[1.01]"
                  : "border-teal-300 hover:border-teal-500"
              } ${isLoadingDoc ? "opacity-75 pointer-events-none" : ""}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
              <div className="w-20 h-20 bg-teal-50 text-teal-600 rounded-3xl mx-auto mb-6 flex items-center justify-center group-hover:scale-110 transition-transform shadow-md">
                {isLoadingDoc ? <Loader2 className="w-10 h-10 animate-spin" /> : <Upload className="w-10 h-10" />}
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-2">
                {isLoadingDoc ? "Preparing your PDF for in-place editing..." : "Upload your PDF file"}
              </h3>
              <p className="text-gray-500 mb-6 text-sm">
                {isLoadingDoc
                  ? "Rendering exact pages and mapping editable text blocks on the server"
                  : "Drag and drop your PDF here, or click anywhere to choose a file from your computer (up to 25 MB)"}
              </p>
              <button
                type="button"
                disabled={isLoadingDoc}
                className="px-6 py-3 bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl font-bold shadow-lg hover:shadow-teal-500/30 transition-all inline-flex items-center gap-2 disabled:opacity-60"
              >
                <FileText className="w-5 h-5" />
                <span>{isLoadingDoc ? "Opening PDF..." : "Choose PDF File"}</span>
              </button>
            </div>

            {/* One-click Sample Documents */}
            <div className="mt-8 bg-white/80 backdrop-blur-sm rounded-2xl p-6 border border-gray-200">
              <div className="flex items-center gap-2 mb-3 text-sm font-bold text-gray-700">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Or test immediately with a sample PDF:</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {samples.map((sample) => (
                  <button
                    key={sample.id}
                    disabled={isLoadingDoc}
                    onClick={() => handleLoadSample(sample)}
                    className={`px-4 py-2 border rounded-xl text-sm font-semibold transition-all flex items-center gap-2 shadow-sm disabled:opacity-50 ${
                      sample.id === "blank-doc"
                        ? "bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100"
                        : "bg-slate-50 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-300 border-gray-200"
                    }`}
                  >
                    {sample.id === "blank-doc" ? (
                      <FilePlus2 className="w-4 h-4 text-teal-600" />
                    ) : (
                      <FileText className="w-4 h-4 text-teal-600" />
                    )}
                    <span>{sample.id === "blank-doc" ? "New Blank PDF" : sample.title}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Security Notice */}
            <div className="mt-8 flex items-center justify-center gap-2 text-xs text-gray-500">
              <Lock className="w-4 h-4 text-emerald-600" />
              <span>
                <strong>Exact Layout Fidelity:</strong> Only the text you modify is replaced directly on your original
                PDF—every logo, banner, column, and graphic stays untouched.
              </span>
            </div>
          </div>
        ) : (
          /* Active In-Place PDF Editor Workspace */
          <div className="flex-1 flex flex-col h-[calc(100vh-4rem)]">
            {/* Top Editor Toolbar */}
            <header className="bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between gap-3 z-20 shadow-sm flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                  <FileText className="w-4 h-4 text-teal-600 flex-shrink-0" />
                  <input
                    type="text"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    aria-label="Document filename"
                    className="font-bold text-sm text-gray-800 bg-transparent border-0 outline-none w-36 sm:w-52 truncate focus:bg-white focus:px-1.5 focus:rounded"
                  />
                </div>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoadingDoc}
                  className="text-xs text-gray-500 hover:text-gray-800 font-semibold underline hidden sm:inline disabled:opacity-50"
                >
                  {isLoadingDoc ? "Uploading..." : "Replace PDF"}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>

              {/* Undo / Redo & Zoom */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleUndo}
                  disabled={history.length === 0}
                  className="p-1.5 text-gray-600 hover:bg-slate-100 rounded-lg disabled:opacity-40 transition-colors"
                  title="Undo (Ctrl+Z)"
                >
                  <Undo className="w-4 h-4" />
                </button>
                <button
                  onClick={handleRedo}
                  disabled={redoList.length === 0}
                  className="p-1.5 text-gray-600 hover:bg-slate-100 rounded-lg disabled:opacity-40 transition-colors"
                  title="Redo (Ctrl+Shift+Z)"
                >
                  <Redo className="w-4 h-4" />
                </button>
                <div className="h-5 w-px bg-gray-200 mx-1" />
                <button
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
                  className="p-1.5 text-gray-600 hover:bg-slate-100 rounded-lg transition-colors"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold text-gray-700 w-11 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(2.0, Number((z + 0.1).toFixed(2))))}
                  className="p-1.5 text-gray-600 hover:bg-slate-100 rounded-lg transition-colors"
                  title="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>

              {/* Actions: Print & Download */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrint}
                  disabled={isPrinting || isExporting}
                  className="p-2 text-gray-700 hover:bg-slate-100 rounded-xl transition-colors border border-gray-200 hidden sm:flex items-center gap-1.5 text-xs font-semibold disabled:opacity-50"
                  title="Print Edited PDF"
                >
                  {isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                  <span>{isPrinting ? "Preparing..." : "Print"}</span>
                </button>
                <button
                  onClick={handleDownloadPdf}
                  disabled={isExporting || isPageUpdating}
                  className="px-4 py-2 bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl text-sm font-bold shadow-md hover:shadow-teal-500/25 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  <span>{isExporting ? "Saving PDF..." : "Download Edited PDF"}</span>
                </button>
              </div>
            </header>

            {/* Primary Tool Ribbon */}
            <div className="bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto z-10">
              <div className="flex items-center gap-1.5">
                {/* In-Place Edit PDF Text Tool (DEFAULT!) */}
                <button
                  onClick={() => {
                    setActiveTool("edit")
                    setSelectedAnnotation(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "edit"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                  title="Click any existing text on the PDF to edit in place (double-click empty area to add new text)"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                  <span>Edit Text</span>
                </button>

                {/* Add New Text anywhere */}
                <button
                  onClick={() => {
                    setActiveTool("text")
                    setSelectedTextBlock(null)
                    setSelectedAnnotation(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "text"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>Add Text</span>
                </button>

                {/* Select / Move added elements */}
                <button
                  onClick={() => {
                    setActiveTool("select")
                    setSelectedTextBlock(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "select"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                  <span>Move</span>
                </button>

                <div className="h-5 w-px bg-gray-200 mx-0.5" />

                {/* Whiteout */}
                <button
                  onClick={() => {
                    setActiveTool("whiteout")
                    setSelectedTextBlock(null)
                    setSelectedAnnotation(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "whiteout"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Whiteout</span>
                </button>

                {/* Freehand Draw */}
                <button
                  onClick={() => {
                    setActiveTool("draw")
                    setSelectedTextBlock(null)
                    setSelectedAnnotation(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "draw"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Draw</span>
                </button>

                {/* Highlight */}
                <button
                  onClick={() => {
                    setActiveTool("highlight")
                    setSelectedTextBlock(null)
                    setSelectedAnnotation(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "highlight"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span>Highlight</span>
                </button>

                {/* Digital Signature */}
                <button
                  onClick={() => setIsSignatureModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 text-blue-700 bg-blue-50 hover:bg-blue-100 transition-all border border-blue-200"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Sign</span>
                </button>

                {/* Shapes */}
                <button
                  onClick={() => {
                    setActiveTool("shape")
                    setSelectedTextBlock(null)
                    setSelectedAnnotation(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "shape"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Shapes</span>
                </button>

                {/* Insert Image */}
                <button
                  onClick={() => imageUploadRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 text-gray-700 hover:bg-slate-100 transition-all border border-gray-200"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                  <span>Image</span>
                </button>
                <input
                  ref={imageUploadRef}
                  type="file"
                  accept="image/*"
                  onChange={handleInsertImage}
                  className="hidden"
                />

                {/* Quick Stamps */}
                <button
                  onClick={() => handleInsertStamp(`DATE: ${new Date().toLocaleDateString()}`, "#2563eb")}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 text-gray-700 hover:bg-slate-100 transition-all border border-gray-200"
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Date</span>
                </button>
                <button
                  onClick={() => handleInsertStamp("APPROVED", "#16a34a")}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-green-700 bg-green-50 hover:bg-green-100 border border-green-200"
                >
                  + Approved
                </button>
              </div>

              {/* Helpful hint on right side */}
              <div className="text-[11px] text-gray-500 font-medium hidden xl:flex items-center gap-1.5 flex-shrink-0">
                {activeTool === "edit" ? (
                  <span>Click any text on the PDF to edit • Double-click blank space to add text</span>
                ) : (
                  <button
                    onClick={() => setActiveTool("edit")}
                    className="text-teal-700 font-bold hover:underline"
                  >
                    Return to Edit Text
                  </button>
                )}
              </div>
            </div>

            {/* Context Bar: Text Formatting (for active in-place PDF text block OR new text annotation) */}
            {showTextFormatBar && (
              <div className="bg-slate-50 border-b border-gray-200 px-5 py-2 flex items-center flex-wrap gap-3 text-xs z-10">
                <span className="font-bold text-gray-600">
                  {activeTextBlockObj ? "Editing PDF Text:" : "Text Style:"}
                </span>

                <select
                  value={activeTextStyleSource ? activeTextStyleSource.fontFamily || "sans-serif" : fontFamily}
                  onMouseDown={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const fam = e.target.value
                    setFontFamily(fam)
                    applyActiveTextStyle({ fontFamily: fam })
                  }}
                  className="px-2 py-1 border rounded bg-white text-gray-800"
                >
                  <option value="sans-serif">Sans-serif (Helvetica)</option>
                  <option value="serif">Serif (Times)</option>
                  <option value="monospace">Monospace (Courier)</option>
                </select>

                <select
                  value={Math.round(activeTextStyleSource ? activeTextStyleSource.fontSize || 12 : fontSize)}
                  onMouseDown={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const sz = Number(e.target.value)
                    setFontSize(sz)
                    applyActiveTextStyle({ fontSize: sz })
                  }}
                  className="px-2 py-1 border rounded bg-white text-gray-800"
                >
                  {[8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 44].map((s) => (
                    <option key={s} value={s}>
                      {s}pt
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const nextBold = !(activeTextStyleSource ? activeTextStyleSource.bold : isBold)
                      setIsBold(nextBold)
                      applyActiveTextStyle({ bold: nextBold })
                    }}
                    className={`px-2 py-1 border rounded font-bold ${
                      (activeTextStyleSource ? activeTextStyleSource.bold : isBold)
                        ? "bg-teal-600 text-white border-teal-600"
                        : "bg-white text-gray-700"
                    }`}
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const nextItalic = !(activeTextStyleSource ? activeTextStyleSource.italic : isItalic)
                      setIsItalic(nextItalic)
                      applyActiveTextStyle({ italic: nextItalic })
                    }}
                    className={`px-2 py-1 border rounded italic ${
                      (activeTextStyleSource ? activeTextStyleSource.italic : isItalic)
                        ? "bg-teal-600 text-white border-teal-600"
                        : "bg-white text-gray-700"
                    }`}
                  >
                    I
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-gray-500">Color:</span>
                  {["#000000", "#1e293b", "#0f766e", "#dc2626", "#2563eb", "#16a34a"].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setTextColor(c)
                        applyActiveTextStyle({ color: c })
                      }}
                      className="w-5 h-5 rounded-full border border-gray-300"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={activeTextStyleSource?.color || textColor}
                    onChange={(e) => {
                      setTextColor(e.target.value)
                      applyActiveTextStyle({ color: e.target.value })
                    }}
                    className="w-6 h-6 p-0 border border-gray-300 rounded cursor-pointer bg-white"
                    title="Custom color"
                  />
                </div>

                {activeTextBlockObj && selectedTextBlock && (
                  <div className="flex items-center gap-2 ml-auto">
                    {isBlockModified(activeTextBlockObj) && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => resetTextBlock(selectedTextBlock.pageIndex, selectedTextBlock.blockId)}
                        className="px-2.5 py-1 bg-white border border-gray-300 hover:bg-slate-100 rounded text-gray-700 font-semibold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Original</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => deleteTextBlock(selectedTextBlock.pageIndex, selectedTextBlock.blockId)}
                      className="px-2.5 py-1 bg-red-50 border border-red-200 hover:bg-red-100 rounded text-red-600 font-semibold flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete Text</span>
                    </button>
                  </div>
                )}

                {!activeTextBlockObj && (
                  <label className="flex items-center gap-1.5 cursor-pointer ml-2">
                    <input
                      type="checkbox"
                      checked={activeAnnotationObj?.type === "text" ? !!activeAnnotationObj.whiteoutBg : isTextWhiteoutBg}
                      onChange={(e) => {
                        setIsTextWhiteoutBg(e.target.checked)
                        if (activeAnnotationObj?.type === "text" && selectedAnnotation) {
                          updateAnnotation(selectedAnnotation.pageIndex, selectedAnnotation.id, {
                            whiteoutBg: e.target.checked,
                          })
                        }
                      }}
                    />
                    <span>White background</span>
                  </label>
                )}
              </div>
            )}

            {/* Context Bar: Draw */}
            {activeTool === "draw" && (
              <div className="bg-slate-50 border-b border-gray-200 px-6 py-2 flex items-center gap-4 text-xs z-10">
                <span className="font-bold text-gray-600">Pen Settings:</span>
                <div className="flex items-center gap-1.5">
                  {["#dc2626", "#000000", "#2563eb", "#16a34a", "#d97706"].map((c) => (
                    <button
                      key={c}
                      onClick={() => setPenColor(c)}
                      className={`w-5 h-5 rounded-full border-2 ${penColor === c ? "border-gray-800 scale-110" : "border-transparent"}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <span>Size:</span>
                  {[2, 4, 8].map((sz) => (
                    <button
                      key={sz}
                      onClick={() => setPenSize(sz)}
                      className={`px-2 py-0.5 border rounded ${penSize === sz ? "bg-teal-600 text-white" : "bg-white"}`}
                    >
                      {sz}px
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Context Bar: Shape */}
            {(activeTool === "shape" || activeAnnotationObj?.type === "shape") && (
              <div className="bg-slate-50 border-b border-gray-200 px-6 py-2 flex items-center flex-wrap gap-4 text-xs z-10">
                <span className="font-bold text-gray-600">Shape Settings:</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setSelectedShape("rectangle")
                      if (activeAnnotationObj?.type === "shape" && selectedAnnotation) {
                        updateAnnotation(selectedAnnotation.pageIndex, selectedAnnotation.id, { shapeType: "rectangle" })
                      }
                    }}
                    className={`px-2.5 py-1 border rounded flex items-center gap-1 ${
                      (activeAnnotationObj?.type === "shape" ? activeAnnotationObj.shapeType : selectedShape) === "rectangle"
                        ? "bg-teal-600 text-white"
                        : "bg-white text-gray-700"
                    }`}
                  >
                    <Square className="w-3 h-3" />
                    <span>Rectangle</span>
                  </button>
                  <button
                    onClick={() => {
                      setSelectedShape("circle")
                      if (activeAnnotationObj?.type === "shape" && selectedAnnotation) {
                        updateAnnotation(selectedAnnotation.pageIndex, selectedAnnotation.id, { shapeType: "circle" })
                      }
                    }}
                    className={`px-2.5 py-1 border rounded flex items-center gap-1 ${
                      (activeAnnotationObj?.type === "shape" ? activeAnnotationObj.shapeType : selectedShape) === "circle"
                        ? "bg-teal-600 text-white"
                        : "bg-white text-gray-700"
                    }`}
                  >
                    <Circle className="w-3 h-3" />
                    <span>Circle / Oval</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-gray-500">Stroke:</span>
                  {["#0f766e", "#dc2626", "#2563eb", "#000000", "#d97706"].map((c) => (
                    <button
                      key={c}
                      onClick={() => {
                        setShapeStrokeColor(c)
                        if (activeAnnotationObj?.type === "shape" && selectedAnnotation) {
                          updateAnnotation(selectedAnnotation.pageIndex, selectedAnnotation.id, { strokeColor: c })
                        }
                      }}
                      className="w-5 h-5 rounded-full border border-gray-300"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-gray-500">Fill:</span>
                  {["transparent", "#ffffff", "#fef9c3", "#dbeafe", "#dcfce7"].map((c) => (
                    <button
                      key={c}
                      onClick={() => {
                        setShapeFillColor(c)
                        if (activeAnnotationObj?.type === "shape" && selectedAnnotation) {
                          updateAnnotation(selectedAnnotation.pageIndex, selectedAnnotation.id, { fillColor: c })
                        }
                      }}
                      title={c === "transparent" ? "No fill" : c}
                      className="w-5 h-5 rounded-full border border-gray-300 flex items-center justify-center text-[9px] text-gray-500"
                      style={{ backgroundColor: c === "transparent" ? "#f8fafc" : c }}
                    >
                      {c === "transparent" ? "/" : ""}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Scanned PDF info banner if no selectable text blocks were found */}
            {totalExtractedBlocks === 0 && (
              <div className="bg-amber-50 border-b border-amber-200 px-5 py-1.5 text-xs text-amber-900 flex items-center justify-between gap-2">
                <span>
                  <strong>Scanned PDF detected:</strong> This PDF contains image pages without selectable text. Use{" "}
                  <strong>Whiteout</strong> + <strong>Add Text</strong> or <strong>Sign</strong> to edit directly over
                  the exact page layout.
                </span>
              </div>
            )}

            {/* Split Workspace: Page Thumbnails + Continuous Scrollable Exact-Layout PDF Pages */}
            <div className="flex-1 flex overflow-hidden">
              {/* Left Thumbnails Sidebar */}
              <aside className="w-48 bg-slate-200 border-r border-gray-300 p-3 overflow-y-auto hidden md:flex flex-col gap-3">
                <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                  Pages ({pages.length})
                </div>
                {pages.map((pageObj, idx) => (
                  <div
                    key={idx}
                    onClick={() => scrollToPage(idx)}
                    className={`relative rounded-xl border-2 p-1.5 cursor-pointer transition-all bg-white shadow-sm hover:shadow ${
                      currentPageIndex === idx
                        ? "border-teal-600 ring-2 ring-teal-200"
                        : "border-gray-300 opacity-80 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={pageObj.image}
                      alt={`Page ${idx + 1}`}
                      className="w-full h-auto object-contain rounded"
                    />
                    <span className="absolute bottom-2 left-2 px-1.5 py-0.5 bg-black/70 text-white text-[10px] font-bold rounded">
                      Page {idx + 1}
                    </span>
                  </div>
                ))}

                <button
                  onClick={handleAddBlankPage}
                  disabled={isPageUpdating}
                  className="w-full py-2.5 border-2 border-dashed border-gray-400 hover:border-teal-600 rounded-xl text-xs font-bold text-gray-600 hover:text-teal-700 transition-colors flex items-center justify-center gap-1 bg-white/50 disabled:opacity-50"
                >
                  {isPageUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Add Blank Page</span>
                </button>
              </aside>

              {/* Center Continuous Scrollable Document Canvas (All Pages Stacked Like a Doc!) */}
              <div
                className="flex-1 bg-slate-200 overflow-auto py-6 px-4 sm:px-8 flex flex-col items-center gap-6"
                onMouseMove={handleWorkspaceMouseMove}
                onMouseUp={handleWorkspaceMouseUp}
              >
                {pages.map((pageObj, pageIdx) => {
                  const pgW = pageObj.width || DEFAULT_PAGE_WIDTH
                  const pgH = pageObj.height || DEFAULT_PAGE_HEIGHT
                  const pageBlocks = textBlocksByPage[pageIdx] || []
                  const pageAnns = annotations[pageIdx] || []
                  const pageDrawAnns = pageAnns.filter((a) => a.type === "draw" && a.points?.length > 1)
                  const isActivePage = currentPageIndex === pageIdx

                  return (
                    <div key={pageIdx} className="flex flex-col items-center flex-shrink-0">
                      {pages.length > 1 && (
                        <div className="w-full flex items-center justify-between mb-1.5 px-1 text-[11px] font-semibold text-gray-500">
                          <span className={isActivePage ? "text-teal-700 font-bold" : ""}>
                            Page {pageIdx + 1} of {pages.length}
                          </span>
                          <span>
                            {Math.round(pgW)} × {Math.round(pgH)} pt
                          </span>
                        </div>
                      )}

                      <div
                        ref={(el) => {
                          pageRefs.current[pageIdx] = el
                        }}
                        onClick={(e) => handleStageClick(e, pageIdx)}
                        onDoubleClick={(e) => handleStageDoubleClick(e, pageIdx)}
                        style={{
                          width: pgW * zoom,
                          height: pgH * zoom,
                        }}
                        className={`relative bg-white shadow-xl rounded-sm overflow-hidden select-none flex-shrink-0 transition-shadow ${
                          isActivePage ? "ring-1 ring-teal-500/40 border border-gray-300" : "border border-gray-300"
                        } ${
                          activeTool === "edit" || activeTool === "select" ? "cursor-default" : "cursor-crosshair"
                        }`}
                      >
                        {/* Exact Uploaded PDF Page Image (100% original layout, logos, borders, colors) */}
                        <img
                          src={pageObj.image}
                          alt={`Page ${pageIdx + 1}`}
                          draggable={false}
                          style={{
                            width: "100%",
                            height: "100%",
                            position: "absolute",
                            top: 0,
                            left: 0,
                          }}
                          className="object-fill pointer-events-none select-none"
                        />

                        {/* Active Freehand Drawing Canvas */}
                        <canvas
                          ref={(el) => {
                            drawCanvasRefs.current[pageIdx] = el
                          }}
                          width={pgW}
                          height={pgH}
                          onMouseDown={(e) => handleDrawMouseDown(e, pageIdx)}
                          onMouseMove={(e) => handleDrawMouseMove(e, pageIdx)}
                          onMouseUp={() => handleDrawMouseUp(pageIdx)}
                          onMouseLeave={() => handleDrawMouseUp(pageIdx)}
                          style={{
                            width: "100%",
                            height: "100%",
                            position: "absolute",
                            top: 0,
                            left: 0,
                            pointerEvents: activeTool === "draw" ? "auto" : "none",
                            zIndex: 25,
                          }}
                        />

                        {/* Scaled Coordinate Layer (In-Place Text Blocks + Annotations) */}
                        <div
                          style={{
                            width: pgW,
                            height: pgH,
                            transform: `scale(${zoom})`,
                            transformOrigin: "top left",
                          }}
                          className="absolute inset-0 pointer-events-none"
                        >
                          {/* 1. In-Place Editable PDF Text Blocks */}
                          {pageBlocks.map((block) => {
                            const isBlockFocused =
                              selectedTextBlock?.pageIndex === pageIdx &&
                              selectedTextBlock?.blockId === block.id
                            const interactive = activeTool === "edit"

                            if (!interactive && !isBlockModified(block)) {
                              return null
                            }

                            return (
                              <div
                                key={block.id}
                                className={interactive ? "" : "pointer-events-none"}
                              >
                                <InlinePdfTextEditor
                                  block={block}
                                  pageWidth={pgW}
                                  isFocused={interactive && isBlockFocused}
                                  onFocus={() => {
                                    setCurrentPageIndex(pageIdx)
                                    setSelectedTextBlock({ pageIndex: pageIdx, blockId: block.id })
                                    setSelectedAnnotation(null)
                                  }}
                                  onChange={(newVal) => {
                                    // Record one undo snapshot when first modifying a block
                                    const firstChange = !isBlockModified(block)
                                    updateTextBlock(
                                      pageIdx,
                                      block.id,
                                      { text: newVal },
                                      { recordUndo: firstChange }
                                    )
                                  }}
                                  onBlur={() => {
                                    // Keep selection if user clicked formatting toolbar; cleared on stage click
                                  }}
                                  onReset={() => resetTextBlock(pageIdx, block.id)}
                                  onDelete={() => deleteTextBlock(pageIdx, block.id)}
                                />
                              </div>
                            )
                          })}

                          {/* 2. Committed Freehand Drawings SVG */}
                          {pageDrawAnns.length > 0 && (
                            <svg
                              width={pgW}
                              height={pgH}
                              viewBox={`0 0 ${pgW} ${pgH}`}
                              className="absolute inset-0 pointer-events-none"
                            >
                              {pageDrawAnns.map((ann) => (
                                <polyline
                                  key={ann.id}
                                  fill="none"
                                  stroke={ann.color || "#dc2626"}
                                  strokeWidth={ann.size || 3}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  points={ann.points.map((pt) => `${pt.x},${pt.y}`).join(" ")}
                                />
                              ))}
                            </svg>
                          )}

                          {/* 3. Added Overlay Annotations */}
                          {pageAnns.map((ann) => {
                            const isSelected =
                              selectedAnnotation?.pageIndex === pageIdx && selectedAnnotation?.id === ann.id

                            if (ann.type === "text") {
                              return (
                                <div
                                  key={ann.id}
                                  onMouseDown={(e) => handleAnnotationMouseDown(e, pageIdx, ann.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    left: ann.x,
                                    top: ann.y - (ann.fontSize || 14),
                                    color: ann.color || "#000000",
                                    fontSize: ann.fontSize || 14,
                                    fontFamily: fontFamilyToCss(ann.fontFamily),
                                    fontWeight: ann.bold ? "bold" : "normal",
                                    fontStyle: ann.italic ? "italic" : "normal",
                                    backgroundColor: ann.whiteoutBg ? "#ffffff" : "transparent",
                                  }}
                                  className={`absolute pointer-events-auto px-0.5 py-0.5 rounded cursor-move transition-shadow z-20 ${
                                    isSelected ? "ring-2 ring-teal-500 bg-teal-50/20" : "hover:ring-1 hover:ring-teal-400"
                                  }`}
                                >
                                  <input
                                    type="text"
                                    value={ann.text}
                                    onChange={(e) => updateAnnotation(pageIdx, ann.id, { text: e.target.value })}
                                    size={Math.max(8, (ann.text || "").length + 1)}
                                    className="bg-transparent border-0 outline-none w-auto min-w-[60px]"
                                    style={{ color: "inherit", font: "inherit" }}
                                  />
                                  {isSelected && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        deleteAnnotation(pageIdx, ann.id)
                                      }}
                                      className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              )
                            }

                            if (ann.type === "whiteout") {
                              return (
                                <div
                                  key={ann.id}
                                  onMouseDown={(e) => handleAnnotationMouseDown(e, pageIdx, ann.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    left: ann.x,
                                    top: ann.y,
                                    width: ann.width,
                                    height: ann.height,
                                    backgroundColor: ann.color || "#ffffff",
                                  }}
                                  className={`absolute pointer-events-auto cursor-move shadow-sm border border-gray-300 z-20 ${
                                    isSelected ? "ring-2 ring-teal-500" : ""
                                  }`}
                                >
                                  {isSelected && (
                                    <>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          deleteAnnotation(pageIdx, ann.id)
                                        }}
                                        className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                      <div
                                        onMouseDown={(e) => {
                                          e.stopPropagation()
                                          pushUndoSnapshot()
                                          setResizingAnn({ pageIndex: pageIdx, id: ann.id })
                                          setResizeStart({
                                            x: e.clientX,
                                            y: e.clientY,
                                            width: ann.width,
                                            height: ann.height,
                                          })
                                        }}
                                        className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-teal-600 cursor-nwse-resize rounded"
                                      />
                                    </>
                                  )}
                                </div>
                              )
                            }

                            if (ann.type === "highlight") {
                              return (
                                <div
                                  key={ann.id}
                                  onMouseDown={(e) => handleAnnotationMouseDown(e, pageIdx, ann.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    left: ann.x,
                                    top: ann.y,
                                    width: ann.width,
                                    height: ann.height,
                                    backgroundColor: ann.color || "rgba(250, 204, 21, 0.45)",
                                  }}
                                  className={`absolute pointer-events-auto cursor-move rounded-sm z-20 ${
                                    isSelected ? "ring-2 ring-teal-500" : ""
                                  }`}
                                >
                                  {isSelected && (
                                    <>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          deleteAnnotation(pageIdx, ann.id)
                                        }}
                                        className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                      <div
                                        onMouseDown={(e) => {
                                          e.stopPropagation()
                                          pushUndoSnapshot()
                                          setResizingAnn({ pageIndex: pageIdx, id: ann.id })
                                          setResizeStart({
                                            x: e.clientX,
                                            y: e.clientY,
                                            width: ann.width,
                                            height: ann.height,
                                          })
                                        }}
                                        className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-teal-600 cursor-nwse-resize rounded"
                                      />
                                    </>
                                  )}
                                </div>
                              )
                            }

                            if (ann.type === "shape") {
                              return (
                                <div
                                  key={ann.id}
                                  onMouseDown={(e) => handleAnnotationMouseDown(e, pageIdx, ann.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    left: ann.x,
                                    top: ann.y,
                                    width: ann.width,
                                    height: ann.height,
                                    borderColor: ann.strokeColor || "#0f766e",
                                    backgroundColor: ann.fillColor || "transparent",
                                    borderRadius: ann.shapeType === "circle" ? "9999px" : "2px",
                                  }}
                                  className={`absolute pointer-events-auto cursor-move border-2 z-20 ${
                                    isSelected ? "ring-2 ring-teal-500" : ""
                                  }`}
                                >
                                  {isSelected && (
                                    <>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          deleteAnnotation(pageIdx, ann.id)
                                        }}
                                        className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                      <div
                                        onMouseDown={(e) => {
                                          e.stopPropagation()
                                          pushUndoSnapshot()
                                          setResizingAnn({ pageIndex: pageIdx, id: ann.id })
                                          setResizeStart({
                                            x: e.clientX,
                                            y: e.clientY,
                                            width: ann.width,
                                            height: ann.height,
                                          })
                                        }}
                                        className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-teal-600 cursor-nwse-resize rounded"
                                      />
                                    </>
                                  )}
                                </div>
                              )
                            }

                            if (ann.type === "stamp") {
                              return (
                                <div
                                  key={ann.id}
                                  onMouseDown={(e) => handleAnnotationMouseDown(e, pageIdx, ann.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    left: ann.x,
                                    top: ann.y,
                                    borderColor: ann.color || "#dc2626",
                                    color: ann.color || "#dc2626",
                                    transform: "rotate(-12deg)",
                                    transformOrigin: "top left",
                                  }}
                                  className={`absolute pointer-events-auto cursor-move border-[3px] px-4 py-1.5 font-extrabold text-base uppercase tracking-wider rounded-md shadow-sm whitespace-nowrap z-20 ${
                                    isSelected ? "ring-2 ring-teal-500" : ""
                                  }`}
                                >
                                  <span>{ann.label}</span>
                                  {isSelected && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        deleteAnnotation(pageIdx, ann.id)
                                      }}
                                      className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              )
                            }

                            if (ann.type === "signature" || ann.type === "image") {
                              return (
                                <div
                                  key={ann.id}
                                  onMouseDown={(e) => handleAnnotationMouseDown(e, pageIdx, ann.id)}
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    left: ann.x,
                                    top: ann.y,
                                    width: ann.width,
                                    height: ann.height,
                                  }}
                                  className={`absolute pointer-events-auto cursor-move z-20 ${
                                    isSelected ? "ring-2 ring-teal-500 p-0.5" : ""
                                  }`}
                                >
                                  <img
                                    src={ann.dataUrl}
                                    alt="Placed element"
                                    className="w-full h-full object-contain pointer-events-none"
                                  />
                                  {isSelected && (
                                    <>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          deleteAnnotation(pageIdx, ann.id)
                                        }}
                                        className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                      <div
                                        onMouseDown={(e) => {
                                          e.stopPropagation()
                                          pushUndoSnapshot()
                                          setResizingAnn({ pageIndex: pageIdx, id: ann.id })
                                          setResizeStart({
                                            x: e.clientX,
                                            y: e.clientY,
                                            width: ann.width,
                                            height: ann.height,
                                          })
                                        }}
                                        className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-teal-600 cursor-nwse-resize rounded"
                                      />
                                    </>
                                  )}
                                </div>
                              )
                            }

                            return null
                          })}
                        </div>

                        {isPageUpdating && isActivePage && (
                          <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center z-30">
                            <div className="bg-white px-4 py-2 rounded-xl shadow-md border border-gray-200 flex items-center gap-2 text-xs font-bold text-teal-700">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Updating PDF on server...</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Bottom Page & Status Bar */}
            <footer className="bg-white border-t border-gray-200 px-5 py-2 flex items-center justify-between z-10 text-xs">
              <div className="flex items-center gap-3 text-gray-600">
                <span className="font-bold text-gray-800">
                  Page {currentPageIndex + 1} of {pages.length}
                </span>
                <span className="text-gray-300">|</span>
                <span className="hidden sm:inline">
                  {totalTextEditsCount > 0 ? (
                    <strong className="text-teal-700">
                      {totalTextEditsCount} text {totalTextEditsCount === 1 ? "edit" : "edits"}
                    </strong>
                  ) : (
                    <span>Click any text to edit in place</span>
                  )}
                  {totalAnnotationsCount > 0 && ` • ${totalAnnotationsCount} added`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleAddBlankPage}
                  disabled={isPageUpdating}
                  className="px-2.5 py-1.5 border rounded-lg hover:bg-slate-50 font-semibold flex items-center gap-1 text-gray-700 md:hidden disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Page</span>
                </button>
                <button
                  onClick={handleRotatePage}
                  disabled={isPageUpdating}
                  className="px-3 py-1.5 border rounded-lg hover:bg-slate-50 font-semibold flex items-center gap-1 text-gray-700 disabled:opacity-50"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rotate 90°</span>
                </button>
                {pages.length > 1 && (
                  <button
                    onClick={handleDeleteCurrentPage}
                    disabled={isPageUpdating}
                    className="px-3 py-1.5 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 font-semibold flex items-center gap-1 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Page</span>
                  </button>
                )}
              </div>
            </footer>
          </div>
        )}

        {/* Signature Pad Modal */}
        {isSignatureModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 animate-fade-in">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  <PenTool className="w-5 h-5 text-teal-600" />
                  <span>Create Digital Signature</span>
                </h3>
                <button
                  onClick={() => setIsSignatureModalOpen(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex bg-slate-100 p-1 rounded-xl mb-4 text-xs font-bold">
                <button
                  onClick={() => setSigMode("draw")}
                  className={`flex-1 py-2 rounded-lg transition-all ${
                    sigMode === "draw" ? "bg-white text-teal-700 shadow-sm" : "text-gray-600"
                  }`}
                >
                  Draw Signature
                </button>
                <button
                  onClick={() => setSigMode("type")}
                  className={`flex-1 py-2 rounded-lg transition-all ${
                    sigMode === "type" ? "bg-white text-teal-700 shadow-sm" : "text-gray-600"
                  }`}
                >
                  Type Signature
                </button>
              </div>

              {sigMode === "draw" ? (
                <div>
                  <div className="border-2 border-dashed border-gray-300 rounded-2xl bg-slate-50 mb-2 overflow-hidden">
                    <canvas
                      ref={sigCanvasRef}
                      width={450}
                      height={180}
                      onMouseDown={handleSigMouseDown}
                      onMouseMove={handleSigMouseMove}
                      onMouseUp={handleSigMouseUp}
                      onMouseLeave={handleSigMouseUp}
                      className="w-full h-44 cursor-crosshair bg-white"
                    />
                  </div>
                  <div className="flex justify-between items-center text-xs text-gray-500 mb-6">
                    <span>Draw your signature above using your mouse or touchpad</span>
                    <button onClick={clearSigCanvas} className="text-red-600 font-semibold hover:underline">
                      Clear
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mb-6">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Your Full Name:</label>
                  <input
                    type="text"
                    value={typedSigText}
                    onChange={(e) => setTypedSigText(e.target.value)}
                    className="w-full px-4 py-2.5 border rounded-xl mb-4 text-sm font-semibold outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <div className="p-6 bg-slate-50 border rounded-2xl text-center">
                    <span className="text-3xl text-blue-900" style={{ fontFamily: typedSigFont }}>
                      {typedSigText || "Your Signature"}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setIsSignatureModalOpen(false)}
                  className="px-4 py-2 border rounded-xl text-xs font-bold text-gray-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAdoptSignature}
                  className="px-6 py-2 bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl text-xs font-bold shadow-lg hover:shadow-teal-500/25"
                >
                  Adopt &amp; Place Signature
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Download Success Toast */}
        {exportSuccess && (
          <div className="fixed bottom-6 right-6 z-50 bg-green-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce">
            <Check className="w-5 h-5 text-green-400" />
            <div>
              <h4 className="font-bold text-sm">Download Complete!</h4>
              <p className="text-xs text-green-200">Your edited PDF has been saved with its exact original layout.</p>
            </div>
          </div>
        )}
      </main>

      {!isDocOpen && <Footer />}
    </div>
  )
}
