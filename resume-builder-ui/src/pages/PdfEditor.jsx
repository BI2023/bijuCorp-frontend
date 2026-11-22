"use client"

import { useState, useEffect, useRef } from "react"
import Navbar from "../components/layout/Navbar"
import Footer from "../components/layout/Footer"
import { pdfEditorAPI } from "../api/pdfEditor.api"
import {
  FileText,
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
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Printer,
  Calendar,
  Sparkles,
  Move,
  Lock,
  AlertCircle,
  Loader2,
} from "lucide-react"

const FALLBACK_SAMPLES = [
  { id: "offer-letter", title: "Job_Offer_Letter.pdf", pages: 1 },
  { id: "consulting-agreement", title: "Consulting_Services_Agreement.pdf", pages: 1 },
]

const DEFAULT_PAGE_WIDTH = 612
const DEFAULT_PAGE_HEIGHT = 792

// Transform page annotations when the underlying PDF page rotates 90 degrees clockwise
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

export default function PdfEditor() {
  const [docId, setDocId] = useState(null)
  const [docName, setDocName] = useState("")
  const [pages, setPages] = useState([]) // Array<{ index, width, height, image }>
  const [currentPageIndex, setCurrentPageIndex] = useState(0)
  const [annotations, setAnnotations] = useState({}) // { [pageIndex]: Array<Annotation> }
  const [history, setHistory] = useState([]) // Undo history
  const [redoList, setRedoList] = useState([]) // Redo history
  const [activeTool, setActiveTool] = useState("select") // 'select' | 'text' | 'draw' | 'highlight' | 'whiteout' | 'shape'
  const [zoom, setZoom] = useState(1.0)
  const [selectedAnnotationId, setSelectedAnnotationId] = useState(null)

  // Async / Backend status states
  const [samples, setSamples] = useState(FALLBACK_SAMPLES)
  const [isLoadingDoc, setIsLoadingDoc] = useState(false)
  const [isPageUpdating, setIsPageUpdating] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)
  const [exportSuccess, setExportSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState("")
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  // Tool settings
  const [textColor, setTextColor] = useState("#000000")
  const [fontSize, setFontSize] = useState(16)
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
  const [isDrawing, setIsDrawing] = useState(false)
  const [currentPath, setCurrentPath] = useState([])

  // Dragging & Resizing state
  const [draggingId, setDraggingId] = useState(null)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  const [resizingId, setResizingId] = useState(null)
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 })

  // Signature Modal state
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false)
  const [sigMode, setSigMode] = useState("draw") // 'draw' | 'type'
  const [typedSigText, setTypedSigText] = useState("Alex Morgan")
  const [typedSigFont] = useState("cursive")
  const sigCanvasRef = useRef(null)
  const [isSigDrawing, setIsSigDrawing] = useState(false)

  // Document Container & Canvas Refs
  const pageContainerRef = useRef(null)
  const drawCanvasRef = useRef(null)
  const fileInputRef = useRef(null)
  const imageUploadRef = useRef(null)

  const currentPage = pages[currentPageIndex] || null
  const pageWidth = currentPage?.width || DEFAULT_PAGE_WIDTH
  const pageHeight = currentPage?.height || DEFAULT_PAGE_HEIGHT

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
        // Keep fallback sample list if backend is temporarily unreachable
      })
    return () => {
      mounted = false
    }
  }, [])

  // Keyboard shortcuts for Undo / Redo / Delete selected annotation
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
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedAnnotationId) {
        e.preventDefault()
        deleteAnnotation(selectedAnnotationId)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  })

  // Apply a freshly loaded backend document session
  const applyLoadedDocument = (data) => {
    const previousDocId = docId
    setDocId(data.doc_id)
    setDocName(data.filename || "document.pdf")
    setPages(data.pages || [])
    setCurrentPageIndex(0)
    setAnnotations({})
    setHistory([])
    setRedoList([])
    setSelectedAnnotationId(null)
    setErrorMessage("")
    if (previousDocId && previousDocId !== data.doc_id) {
      pdfEditorAPI.deleteSession(previousDocId)
    }
  }

  // Save state to undo history
  const recordHistory = (newAnnotations) => {
    setHistory((prev) => [...prev.slice(-20), annotations])
    setRedoList([])
    setAnnotations(newAnnotations)
  }

  // Undo
  const handleUndo = () => {
    if (history.length === 0) return
    const prev = history[history.length - 1]
    setRedoList((r) => [annotations, ...r])
    setAnnotations(prev)
    setHistory((h) => h.slice(0, -1))
  }

  // Redo
  const handleRedo = () => {
    if (redoList.length === 0) return
    const next = redoList[0]
    setHistory((h) => [...h, annotations])
    setAnnotations(next)
    setRedoList((r) => r.slice(1))
  }

  // Load a sample document generated on the backend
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

  // Upload a PDF file to backend for parsing & rendering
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

  // Add a blank page on the backend
  const handleAddBlankPage = async () => {
    if (!docId || isPageUpdating) return
    setIsPageUpdating(true)
    setErrorMessage("")
    try {
      const data = await pdfEditorAPI.addBlankPage(docId, {
        width: pageWidth,
        height: pageHeight,
      })
      const newPages = [...pages, data.page]
      setPages(newPages)
      setCurrentPageIndex(newPages.length - 1)
      setSelectedAnnotationId(null)
    } catch (err) {
      setErrorMessage(err.message || "Failed to add blank page.")
    } finally {
      setIsPageUpdating(false)
    }
  }

  // Delete current page on the backend & re-index annotations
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

      const reindexedAnns = {}
      Object.entries(annotations).forEach(([key, val]) => {
        const idx = Number(key)
        if (idx < targetIdx) {
          reindexedAnns[idx] = val
        } else if (idx > targetIdx) {
          reindexedAnns[idx - 1] = val
        }
      })

      setPages(newPages)
      setAnnotations(reindexedAnns)
      setHistory([])
      setRedoList([])
      setCurrentPageIndex(Math.max(0, targetIdx - 1))
      setSelectedAnnotationId(null)
    } catch (err) {
      setErrorMessage(err.message || "Failed to delete page.")
    } finally {
      setIsPageUpdating(false)
    }
  }

  // Rotate current page 90 degrees clockwise on the backend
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

      if (annotations[targetIdx]?.length) {
        const rotatedAnns = rotatePageAnnotationsCW(annotations[targetIdx], oldHeight)
        setAnnotations((prev) => ({ ...prev, [targetIdx]: rotatedAnns }))
      }
      setSelectedAnnotationId(null)
    } catch (err) {
      setErrorMessage(err.message || "Failed to rotate page.")
    } finally {
      setIsPageUpdating(false)
    }
  }

  // Get current page's annotations
  const currentAnnotations = annotations[currentPageIndex] || []

  // Add an annotation to current page
  const addAnnotation = (annotation) => {
    const newId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const newAnnotations = {
      ...annotations,
      [currentPageIndex]: [...currentAnnotations, { ...annotation, id: newId }],
    }
    recordHistory(newAnnotations)
    if (annotation.type !== "draw") {
      setSelectedAnnotationId(newId)
    }
  }

  // Update an annotation (with optional history skip for smooth dragging/resizing)
  const updateAnnotation = (id, updates, { skipHistory = false } = {}) => {
    const newAnnotations = {
      ...annotations,
      [currentPageIndex]: currentAnnotations.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    }
    if (skipHistory) {
      setAnnotations(newAnnotations)
    } else {
      recordHistory(newAnnotations)
    }
  }

  // Delete an annotation
  const deleteAnnotation = (id) => {
    const newAnnotations = {
      ...annotations,
      [currentPageIndex]: currentAnnotations.filter((item) => item.id !== id),
    }
    recordHistory(newAnnotations)
    setSelectedAnnotationId(null)
  }

  // Stage click: place text or whiteout or highlight or shape when clicking canvas
  const handleStageClick = (e) => {
    if (activeTool === "select") {
      setSelectedAnnotationId(null)
      return
    }
    if (activeTool === "draw") return

    const rect = pageContainerRef.current?.getBoundingClientRect()
    if (!rect) return

    const x = Math.round((e.clientX - rect.left) / zoom)
    const y = Math.round((e.clientY - rect.top) / zoom)

    if (activeTool === "text") {
      addAnnotation({
        type: "text",
        x: Math.max(10, x - 50),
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
      addAnnotation({
        type: "whiteout",
        x: Math.max(10, x - 60),
        y: Math.max(10, y - 12),
        width: 120,
        height: 24,
        color: whiteoutColor,
      })
      setActiveTool("select")
    } else if (activeTool === "highlight") {
      addAnnotation({
        type: "highlight",
        x: Math.max(10, x - 80),
        y: Math.max(10, y - 10),
        width: 160,
        height: 20,
        color: highlightColor,
      })
      setActiveTool("select")
    } else if (activeTool === "shape") {
      addAnnotation({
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

  // Freehand drawing handlers on overlay canvas
  const handleDrawMouseDown = (e) => {
    if (activeTool !== "draw") return
    setIsDrawing(true)
    const rect = pageContainerRef.current?.getBoundingClientRect()
    if (!rect) return
    const x = (e.clientX - rect.left) / zoom
    const y = (e.clientY - rect.top) / zoom
    setCurrentPath([{ x, y }])
  }

  const handleDrawMouseMove = (e) => {
    if (!isDrawing || activeTool !== "draw") return
    const rect = pageContainerRef.current?.getBoundingClientRect()
    if (!rect) return
    const x = (e.clientX - rect.left) / zoom
    const y = (e.clientY - rect.top) / zoom
    const nextPath = [...currentPath, { x, y }]
    setCurrentPath(nextPath)

    if (drawCanvasRef.current && nextPath.length > 1) {
      const ctx = drawCanvasRef.current.getContext("2d")
      ctx.clearRect(0, 0, drawCanvasRef.current.width, drawCanvasRef.current.height)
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

  const handleDrawMouseUp = () => {
    if (!isDrawing || activeTool !== "draw") return
    setIsDrawing(false)
    if (currentPath.length > 1) {
      addAnnotation({
        type: "draw",
        points: currentPath,
        color: penColor,
        size: penSize,
      })
    }
    setCurrentPath([])
    if (drawCanvasRef.current) {
      const ctx = drawCanvasRef.current.getContext("2d")
      ctx.clearRect(0, 0, drawCanvasRef.current.width, drawCanvasRef.current.height)
    }
  }

  // Handle Dragging an annotation
  const handleAnnotationMouseDown = (e, id) => {
    if (activeTool !== "select") return
    e.stopPropagation()
    setSelectedAnnotationId(id)
    setDraggingId(id)
    setHistory((prev) => [...prev.slice(-20), annotations])
    setRedoList([])

    const ann = currentAnnotations.find((a) => a.id === id)
    if (!ann) return
    setDragOffset({
      x: e.clientX - ann.x * zoom,
      y: e.clientY - ann.y * zoom,
    })
  }

  const handleStageMouseMove = (e) => {
    if (draggingId) {
      const newX = Math.round((e.clientX - dragOffset.x) / zoom)
      const newY = Math.round((e.clientY - dragOffset.y) / zoom)
      updateAnnotation(draggingId, { x: newX, y: newY }, { skipHistory: true })
    } else if (resizingId) {
      const deltaX = (e.clientX - resizeStart.x) / zoom
      const deltaY = (e.clientY - resizeStart.y) / zoom
      const newW = Math.max(30, Math.round(resizeStart.width + deltaX))
      const newH = Math.max(16, Math.round(resizeStart.height + deltaY))
      updateAnnotation(resizingId, { width: newW, height: newH }, { skipHistory: true })
    }
  }

  const handleStageMouseUp = () => {
    if (draggingId) setDraggingId(null)
    if (resizingId) setResizingId(null)
  }

  // Image insertion handler
  const handleInsertImage = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const dataUrl = event.target.result
      addAnnotation({
        type: "image",
        x: 100,
        y: 100,
        width: 140,
        height: 100,
        dataUrl,
      })
      setActiveTool("select")
    }
    reader.readAsDataURL(file)
    if (imageUploadRef.current) {
      imageUploadRef.current.value = ""
    }
  }

  // Stamp quick insertion
  const handleInsertStamp = (label, color = "#dc2626") => {
    addAnnotation({
      type: "stamp",
      x: 150,
      y: 150,
      label,
      color,
    })
    setActiveTool("select")
  }

  // Signature canvas handlers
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

  const handleSigMouseUp = () => {
    setIsSigDrawing(false)
  }

  const clearSigCanvas = () => {
    if (sigCanvasRef.current) {
      const ctx = sigCanvasRef.current.getContext("2d")
      ctx.clearRect(0, 0, sigCanvasRef.current.width, sigCanvasRef.current.height)
    }
  }

  // Save Signature onto PDF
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

    addAnnotation({
      type: "signature",
      x: 100,
      y: Math.min(350, Math.max(60, Math.round(pageHeight - 150))),
      width: 180,
      height: 70,
      dataUrl: sigDataUrl,
    })
    setIsSignatureModalOpen(false)
    setActiveTool("select")
  }

  // Compile and download edited PDF from the backend
  const handleDownloadPdf = async () => {
    if (!docId || pages.length === 0 || isExporting) return
    setIsExporting(true)
    setErrorMessage("")

    try {
      await pdfEditorAPI.downloadEditedPdf(docId, annotations, docName)
      setExportSuccess(true)
      setTimeout(() => setExportSuccess(false), 4000)
    } catch (err) {
      setErrorMessage(err.message || "Failed to export edited PDF.")
    } finally {
      setIsExporting(false)
    }
  }

  // Compile on backend and open compiled PDF for printing
  const handlePrint = async () => {
    if (!docId || pages.length === 0 || isPrinting) return
    setIsPrinting(true)
    setErrorMessage("")

    try {
      const { blob } = await pdfEditorAPI.exportPdf(docId, annotations, docName, {
        disposition: "inline",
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
              // Browser PDF viewer handles print natively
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

  const drawAnnotations = currentAnnotations.filter((ann) => ann.type === "draw" && ann.points?.length > 1)
  const selectedAnnotation = currentAnnotations.find((a) => a.id === selectedAnnotationId) || null

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Navbar />

      {/* Main Workspace */}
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

        {pages.length === 0 ? (
          /* Empty / Upload View */
          <div className="max-w-4xl mx-auto w-full px-4 py-12 flex-1 flex flex-col justify-center">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-teal-50 text-teal-700 rounded-full text-sm font-semibold mb-3 border border-teal-200">
                <FileText className="w-4 h-4 text-teal-600" />
                <span>Free & Unlimited Online PDF Editor</span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">
                Edit, Sign & Annotate Any PDF
              </h1>
              <p className="text-lg text-gray-600 max-w-2xl mx-auto">
                Add text, erase unwanted content with whiteout, draw signatures, highlight important clauses, and
                download a sharp vector-edited PDF in seconds.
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
                {isLoadingDoc ? "Processing your PDF on server..." : "Upload your PDF file"}
              </h3>
              <p className="text-gray-500 mb-6 text-sm">
                {isLoadingDoc
                  ? "Rendering pages and preparing your editing workspace"
                  : "Drag and drop your PDF here, or click anywhere to choose a file from your computer (up to 25 MB)"}
              </p>
              <button
                type="button"
                disabled={isLoadingDoc}
                className="px-6 py-3 bg-gradient-to-r from-teal-500 to-teal-600 text-white rounded-xl font-bold shadow-lg hover:shadow-teal-500/30 transition-all inline-flex items-center gap-2 disabled:opacity-60"
              >
                <FileText className="w-5 h-5" />
                <span>{isLoadingDoc ? "Loading PDF..." : "Choose PDF File"}</span>
              </button>
            </div>

            {/* One-click Sample Documents */}
            <div className="mt-8 bg-white/80 backdrop-blur-sm rounded-2xl p-6 border border-gray-200">
              <div className="flex items-center gap-2 mb-3 text-sm font-bold text-gray-700">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Or test immediately with a sample document:</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {samples.map((sample) => (
                  <button
                    key={sample.id}
                    disabled={isLoadingDoc}
                    onClick={() => handleLoadSample(sample)}
                    className="px-4 py-2 bg-slate-50 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-300 border border-gray-200 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    <FileText className="w-4 h-4 text-teal-600" />
                    <span>{sample.title}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Security Notice */}
            <div className="mt-8 flex items-center justify-center gap-2 text-xs text-gray-500">
              <Lock className="w-4 h-4 text-emerald-600" />
              <span>
                <strong>Secure Backend Processing:</strong> Your PDF keeps full vector quality and selectable text, and
                temporary sessions are automatically purged.
              </span>
            </div>
          </div>
        ) : (
          /* Active Editor Canvas View */
          <div className="flex-1 flex flex-col h-[calc(100vh-4rem)]">
            {/* Top Editor Toolbar */}
            <header className="bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between gap-4 z-20 shadow-sm flex-wrap">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                  <FileText className="w-4 h-4 text-teal-600" />
                  <span className="font-bold text-sm text-gray-800 max-w-[180px] sm:max-w-xs truncate">
                    {docName}
                  </span>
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

              {/* Zoom & History Controls */}
              <div className="flex items-center gap-2">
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
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
                  className="p-1.5 text-gray-600 hover:bg-slate-100 rounded-lg transition-colors"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold text-gray-700 w-12 text-center">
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
                  title="Print PDF"
                >
                  {isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                  <span>{isPrinting ? "Preparing..." : "Print"}</span>
                </button>
                <button
                  onClick={handleDownloadPdf}
                  disabled={isExporting || isPageUpdating}
                  className="px-5 py-2 bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl text-sm font-bold shadow-md hover:shadow-teal-500/25 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  <span>{isExporting ? "Compiling PDF..." : "Download Edited PDF"}</span>
                </button>
              </div>
            </header>

            {/* Secondary Tool Selection Ribbon */}
            <div className="bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto z-10">
              <div className="flex items-center gap-1.5">
                {/* Select Tool */}
                <button
                  onClick={() => {
                    setActiveTool("select")
                    setSelectedAnnotationId(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "select"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                  <span>Select / Move</span>
                </button>

                {/* Text Tool */}
                <button
                  onClick={() => {
                    setActiveTool("text")
                    setSelectedAnnotationId(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "text"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>Text</span>
                </button>

                {/* Whiteout Tool */}
                <button
                  onClick={() => {
                    setActiveTool("whiteout")
                    setSelectedAnnotationId(null)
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

                {/* Freehand Pen */}
                <button
                  onClick={() => {
                    setActiveTool("draw")
                    setSelectedAnnotationId(null)
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    activeTool === "draw"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-slate-100"
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Draw / Pen</span>
                </button>

                {/* Highlight */}
                <button
                  onClick={() => {
                    setActiveTool("highlight")
                    setSelectedAnnotationId(null)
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
                  <span>Sign Document</span>
                </button>

                {/* Shapes */}
                <button
                  onClick={() => {
                    setActiveTool("shape")
                    setSelectedAnnotationId(null)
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

                {/* Add Image */}
                <button
                  onClick={() => imageUploadRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 text-gray-700 hover:bg-slate-100 transition-all border border-gray-200"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                  <span>Insert Image</span>
                </button>
                <input
                  ref={imageUploadRef}
                  type="file"
                  accept="image/*"
                  onChange={handleInsertImage}
                  className="hidden"
                />

                {/* Date Stamp */}
                <button
                  onClick={() => handleInsertStamp(`DATE: ${new Date().toLocaleDateString()}`, "#2563eb")}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 text-gray-700 hover:bg-slate-100 transition-all border border-gray-200"
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Date Stamp</span>
                </button>

                {/* Approved Stamp */}
                <button
                  onClick={() => handleInsertStamp("APPROVED", "#16a34a")}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-green-700 bg-green-50 hover:bg-green-100 border border-green-200"
                >
                  + Approved Stamp
                </button>
              </div>

              {/* Clear Page Annotations */}
              <button
                onClick={() => {
                  const updated = { ...annotations, [currentPageIndex]: [] }
                  recordHistory(updated)
                  setSelectedAnnotationId(null)
                }}
                className="text-xs text-red-600 hover:text-red-700 font-semibold flex items-center gap-1 px-2 py-1 rounded flex-shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear Annotations</span>
              </button>
            </div>

            {/* Context Tool Controls Bar: Text */}
            {(activeTool === "text" || selectedAnnotation?.type === "text") && (
              <div className="bg-slate-50 border-b border-gray-200 px-6 py-2 flex items-center flex-wrap gap-4 text-xs">
                <span className="font-bold text-gray-600">Text Settings:</span>
                <select
                  value={selectedAnnotation?.type === "text" ? selectedAnnotation.fontFamily || "sans-serif" : fontFamily}
                  onChange={(e) => {
                    const fam = e.target.value
                    setFontFamily(fam)
                    if (selectedAnnotation?.type === "text") updateAnnotation(selectedAnnotation.id, { fontFamily: fam })
                  }}
                  className="px-2 py-1 border rounded bg-white text-gray-800"
                >
                  <option value="sans-serif">Sans-serif (Helvetica)</option>
                  <option value="serif">Serif (Times)</option>
                  <option value="monospace">Monospace (Courier)</option>
                </select>

                <select
                  value={selectedAnnotation?.type === "text" ? selectedAnnotation.fontSize || 16 : fontSize}
                  onChange={(e) => {
                    const sz = Number(e.target.value)
                    setFontSize(sz)
                    if (selectedAnnotation?.type === "text") updateAnnotation(selectedAnnotation.id, { fontSize: sz })
                  }}
                  className="px-2 py-1 border rounded bg-white text-gray-800"
                >
                  {[12, 14, 16, 18, 20, 24, 28, 32].map((s) => (
                    <option key={s} value={s}>
                      {s}pt
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      const nextBold = !(selectedAnnotation?.type === "text" ? selectedAnnotation.bold : isBold)
                      setIsBold(nextBold)
                      if (selectedAnnotation?.type === "text") updateAnnotation(selectedAnnotation.id, { bold: nextBold })
                    }}
                    className={`px-2 py-1 border rounded font-bold ${
                      (selectedAnnotation?.type === "text" ? selectedAnnotation.bold : isBold)
                        ? "bg-teal-600 text-white"
                        : "bg-white text-gray-700"
                    }`}
                  >
                    B
                  </button>
                  <button
                    onClick={() => {
                      const nextItalic = !(selectedAnnotation?.type === "text" ? selectedAnnotation.italic : isItalic)
                      setIsItalic(nextItalic)
                      if (selectedAnnotation?.type === "text") updateAnnotation(selectedAnnotation.id, { italic: nextItalic })
                    }}
                    className={`px-2 py-1 border rounded italic ${
                      (selectedAnnotation?.type === "text" ? selectedAnnotation.italic : isItalic)
                        ? "bg-teal-600 text-white"
                        : "bg-white text-gray-700"
                    }`}
                  >
                    I
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-gray-500">Color:</span>
                  {["#000000", "#dc2626", "#2563eb", "#16a34a", "#9333ea"].map((c) => (
                    <button
                      key={c}
                      onClick={() => {
                        setTextColor(c)
                        if (selectedAnnotation?.type === "text") updateAnnotation(selectedAnnotation.id, { color: c })
                      }}
                      className="w-5 h-5 rounded-full border border-gray-300"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>

                <label className="flex items-center gap-1.5 cursor-pointer ml-2">
                  <input
                    type="checkbox"
                    checked={selectedAnnotation?.type === "text" ? !!selectedAnnotation.whiteoutBg : isTextWhiteoutBg}
                    onChange={(e) => {
                      setIsTextWhiteoutBg(e.target.checked)
                      if (selectedAnnotation?.type === "text") {
                        updateAnnotation(selectedAnnotation.id, { whiteoutBg: e.target.checked })
                      }
                    }}
                  />
                  <span>White background (Opaque)</span>
                </label>
              </div>
            )}

            {/* Context Tool Controls Bar: Draw */}
            {activeTool === "draw" && (
              <div className="bg-slate-50 border-b border-gray-200 px-6 py-2 flex items-center gap-4 text-xs">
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

            {/* Context Tool Controls Bar: Shape */}
            {(activeTool === "shape" || selectedAnnotation?.type === "shape") && (
              <div className="bg-slate-50 border-b border-gray-200 px-6 py-2 flex items-center flex-wrap gap-4 text-xs">
                <span className="font-bold text-gray-600">Shape Settings:</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      setSelectedShape("rectangle")
                      if (selectedAnnotation?.type === "shape") {
                        updateAnnotation(selectedAnnotation.id, { shapeType: "rectangle" })
                      }
                    }}
                    className={`px-2.5 py-1 border rounded flex items-center gap-1 ${
                      (selectedAnnotation?.type === "shape" ? selectedAnnotation.shapeType : selectedShape) === "rectangle"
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
                      if (selectedAnnotation?.type === "shape") {
                        updateAnnotation(selectedAnnotation.id, { shapeType: "circle" })
                      }
                    }}
                    className={`px-2.5 py-1 border rounded flex items-center gap-1 ${
                      (selectedAnnotation?.type === "shape" ? selectedAnnotation.shapeType : selectedShape) === "circle"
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
                        if (selectedAnnotation?.type === "shape") {
                          updateAnnotation(selectedAnnotation.id, { strokeColor: c })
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
                        if (selectedAnnotation?.type === "shape") {
                          updateAnnotation(selectedAnnotation.id, { fillColor: c })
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

            {/* Split Canvas Layout: Thumbnails + Main View */}
            <div className="flex-1 flex overflow-hidden">
              {/* Left Thumbnails Strip */}
              <aside className="w-48 bg-slate-200 border-r border-gray-300 p-3 overflow-y-auto hidden md:flex flex-col gap-3">
                <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                  Pages ({pages.length})
                </div>
                {pages.map((pageObj, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setCurrentPageIndex(idx)
                      setSelectedAnnotationId(null)
                    }}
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

              {/* Center Canvas Area */}
              <div
                className="flex-1 bg-slate-200 overflow-auto p-4 sm:p-8 flex items-start justify-center"
                onMouseMove={handleStageMouseMove}
                onMouseUp={handleStageMouseUp}
              >
                {/* Simulated Paper Sheet */}
                <div
                  ref={pageContainerRef}
                  onClick={handleStageClick}
                  style={{
                    width: pageWidth * zoom,
                    height: pageHeight * zoom,
                  }}
                  className={`relative bg-white shadow-2xl rounded border border-gray-300 overflow-hidden select-none flex-shrink-0 ${
                    activeTool === "select" ? "cursor-default" : "cursor-crosshair"
                  }`}
                >
                  {/* Backend-rendered Base PDF Page */}
                  {currentPage && (
                    <img
                      src={currentPage.image}
                      alt={`Page ${currentPageIndex + 1}`}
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
                  )}

                  {/* Active Freehand Draw Canvas */}
                  <canvas
                    ref={drawCanvasRef}
                    width={pageWidth}
                    height={pageHeight}
                    onMouseDown={handleDrawMouseDown}
                    onMouseMove={handleDrawMouseMove}
                    onMouseUp={handleDrawMouseUp}
                    onMouseLeave={handleDrawMouseUp}
                    style={{
                      width: "100%",
                      height: "100%",
                      position: "absolute",
                      top: 0,
                      left: 0,
                      pointerEvents: activeTool === "draw" ? "auto" : "none",
                      zIndex: 10,
                    }}
                  />

                  {/* Annotations Overlay Layer */}
                  <div
                    style={{
                      width: pageWidth,
                      height: pageHeight,
                      transform: `scale(${zoom})`,
                      transformOrigin: "top left",
                    }}
                    className="absolute inset-0 pointer-events-none"
                  >
                    {/* Committed Freehand Drawings SVG Layer */}
                    {drawAnnotations.length > 0 && (
                      <svg
                        width={pageWidth}
                        height={pageHeight}
                        viewBox={`0 0 ${pageWidth} ${pageHeight}`}
                        className="absolute inset-0 pointer-events-none"
                      >
                        {drawAnnotations.map((ann) => (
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

                    {currentAnnotations.map((ann) => {
                      const isSelected = selectedAnnotationId === ann.id

                      if (ann.type === "text") {
                        return (
                          <div
                            key={ann.id}
                            onMouseDown={(e) => handleAnnotationMouseDown(e, ann.id)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              left: ann.x,
                              top: ann.y - (ann.fontSize || 16),
                              color: ann.color || "#000000",
                              fontSize: ann.fontSize || 16,
                              fontFamily: ann.fontFamily || "sans-serif",
                              fontWeight: ann.bold ? "bold" : "normal",
                              fontStyle: ann.italic ? "italic" : "normal",
                              backgroundColor: ann.whiteoutBg ? "#ffffff" : "transparent",
                            }}
                            className={`absolute pointer-events-auto px-0.5 py-0.5 rounded cursor-move transition-shadow ${
                              isSelected ? "ring-2 ring-teal-500 bg-teal-50/20" : ""
                            }`}
                          >
                            <input
                              type="text"
                              value={ann.text}
                              onChange={(e) => updateAnnotation(ann.id, { text: e.target.value })}
                              size={Math.max(8, (ann.text || "").length + 1)}
                              className="bg-transparent border-0 outline-none w-auto min-w-[60px]"
                              style={{ color: "inherit", font: "inherit" }}
                            />
                            {isSelected && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  deleteAnnotation(ann.id)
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
                            onMouseDown={(e) => handleAnnotationMouseDown(e, ann.id)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              left: ann.x,
                              top: ann.y,
                              width: ann.width,
                              height: ann.height,
                              backgroundColor: ann.color || "#ffffff",
                            }}
                            className={`absolute pointer-events-auto cursor-move shadow-sm border border-gray-300 ${
                              isSelected ? "ring-2 ring-teal-500" : ""
                            }`}
                          >
                            {isSelected && (
                              <>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    deleteAnnotation(ann.id)
                                  }}
                                  className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                                <div
                                  onMouseDown={(e) => {
                                    e.stopPropagation()
                                    setHistory((prev) => [...prev.slice(-20), annotations])
                                    setRedoList([])
                                    setResizingId(ann.id)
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
                            onMouseDown={(e) => handleAnnotationMouseDown(e, ann.id)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              left: ann.x,
                              top: ann.y,
                              width: ann.width,
                              height: ann.height,
                              backgroundColor: ann.color || "rgba(250, 204, 21, 0.45)",
                            }}
                            className={`absolute pointer-events-auto cursor-move rounded-sm ${
                              isSelected ? "ring-2 ring-teal-500" : ""
                            }`}
                          >
                            {isSelected && (
                              <>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    deleteAnnotation(ann.id)
                                  }}
                                  className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                                <div
                                  onMouseDown={(e) => {
                                    e.stopPropagation()
                                    setHistory((prev) => [...prev.slice(-20), annotations])
                                    setRedoList([])
                                    setResizingId(ann.id)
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
                            onMouseDown={(e) => handleAnnotationMouseDown(e, ann.id)}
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
                            className={`absolute pointer-events-auto cursor-move border-2 ${
                              isSelected ? "ring-2 ring-teal-500" : ""
                            }`}
                          >
                            {isSelected && (
                              <>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    deleteAnnotation(ann.id)
                                  }}
                                  className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                                <div
                                  onMouseDown={(e) => {
                                    e.stopPropagation()
                                    setHistory((prev) => [...prev.slice(-20), annotations])
                                    setRedoList([])
                                    setResizingId(ann.id)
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
                            onMouseDown={(e) => handleAnnotationMouseDown(e, ann.id)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              left: ann.x,
                              top: ann.y,
                              borderColor: ann.color || "#dc2626",
                              color: ann.color || "#dc2626",
                              transform: "rotate(-12deg)",
                              transformOrigin: "top left",
                            }}
                            className={`absolute pointer-events-auto cursor-move border-[3px] px-4 py-1.5 font-extrabold text-base uppercase tracking-wider rounded-md shadow-sm whitespace-nowrap ${
                              isSelected ? "ring-2 ring-teal-500" : ""
                            }`}
                          >
                            <span>{ann.label}</span>
                            {isSelected && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  deleteAnnotation(ann.id)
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
                            onMouseDown={(e) => handleAnnotationMouseDown(e, ann.id)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              left: ann.x,
                              top: ann.y,
                              width: ann.width,
                              height: ann.height,
                            }}
                            className={`absolute pointer-events-auto cursor-move ${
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
                                    deleteAnnotation(ann.id)
                                  }}
                                  className="absolute -top-3 -right-3 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-[10px] shadow"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                                <div
                                  onMouseDown={(e) => {
                                    e.stopPropagation()
                                    setHistory((prev) => [...prev.slice(-20), annotations])
                                    setRedoList([])
                                    setResizingId(ann.id)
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

                  {/* Loading overlay during page operations */}
                  {isPageUpdating && (
                    <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center z-20">
                      <div className="bg-white px-4 py-2 rounded-xl shadow-md border border-gray-200 flex items-center gap-2 text-xs font-bold text-teal-700">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Updating PDF on server...</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Page Navigation Bar */}
            <footer className="bg-white border-t border-gray-200 px-6 py-2.5 flex items-center justify-between z-10 text-xs">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setCurrentPageIndex((p) => Math.max(0, p - 1))
                    setSelectedAnnotationId(null)
                  }}
                  disabled={currentPageIndex === 0}
                  className="px-3 py-1.5 border rounded-lg hover:bg-slate-50 disabled:opacity-40 font-semibold flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous Page</span>
                </button>
                <span className="font-bold text-gray-700">
                  Page {currentPageIndex + 1} of {pages.length}
                </span>
                <button
                  onClick={() => {
                    setCurrentPageIndex((p) => Math.min(pages.length - 1, p + 1))
                    setSelectedAnnotationId(null)
                  }}
                  disabled={currentPageIndex === pages.length - 1}
                  className="px-3 py-1.5 border rounded-lg hover:bg-slate-50 disabled:opacity-40 font-semibold flex items-center gap-1"
                >
                  <span>Next Page</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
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

              {/* Mode Switcher */}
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
                  Adopt & Place Signature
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
              <p className="text-xs text-green-200">Your edited PDF has been compiled and saved.</p>
            </div>
          </div>
        )}
      </main>

      {pages.length === 0 && <Footer />}
    </div>
  )
}
