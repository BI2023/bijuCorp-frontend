"use client"

import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom"
import { AuthProvider } from "./context/AuthContext"
import { WalletProvider } from "./context/WalletContext"
import ProtectedRoute from "./routes/ProtectedRoute"
import Home from "./pages/Home"
import Login from "./pages/auth/Login"
import Register from "./pages/auth/Register"
import Dashboard from "./pages/dashboard/Dashboard"
import ResumeBuilder from "./pages/dashboard/ResumeBuilder"
import MyResumes from "./pages/dashboard/MyResumes"
import Wallet from "./pages/dashboard/Wallet"
import Transactions from "./pages/dashboard/Transactions"
import StudyDocs from "./pages/StudyDocs"
import LearningTopic from "./pages/LearningTopic"
import Projects from "./pages/Projects"
import ProjectDetails from "./pages/ProjectDetails"
import YoutubeDownloader from "./pages/YoutubeDownloader"
import PdfEditor from "./pages/PdfEditor"
import { ROUTES } from "./utils/constants"

function App() {
  return (
    <Router>
      <AuthProvider>
        <WalletProvider>
          <Routes>
            <Route path={ROUTES.HOME} element={<Home />} />
            <Route path={ROUTES.LOGIN} element={<Login />} />
            <Route path={ROUTES.REGISTER} element={<Register />} />
            <Route path={ROUTES.STUDY_DOCS} element={<StudyDocs />} />
            <Route path={`${ROUTES.STUDY_DOCS}/:id`} element={<LearningTopic />} />
            <Route path="/docs" element={<Navigate to={ROUTES.STUDY_DOCS} replace />} />
            <Route path="/learning-hub" element={<Navigate to={ROUTES.STUDY_DOCS} replace />} />
            <Route path={ROUTES.PROJECTS} element={<Projects />} />
            <Route path={`${ROUTES.PROJECTS}/:id`} element={<ProjectDetails />} />
            <Route path={ROUTES.YOUTUBE_DOWNLOADER} element={<YoutubeDownloader />} />
            <Route path="/tools/youtube-downloader" element={<Navigate to={ROUTES.YOUTUBE_DOWNLOADER} replace />} />
            <Route path="/dashboard/youtube-downloader" element={<Navigate to={ROUTES.YOUTUBE_DOWNLOADER} replace />} />
            <Route path={ROUTES.PDF_EDITOR} element={<PdfEditor />} />
            <Route path="/tools/pdf-editor" element={<Navigate to={ROUTES.PDF_EDITOR} replace />} />
            <Route path="/dashboard/pdf-editor" element={<Navigate to={ROUTES.PDF_EDITOR} replace />} />

            <Route
              path={ROUTES.DASHBOARD}
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.RESUME_BUILDER}
              element={
                <ProtectedRoute>
                  <ResumeBuilder />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.MY_RESUMES}
              element={
                <ProtectedRoute>
                  <MyResumes />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.WALLET}
              element={
                <ProtectedRoute>
                  <Wallet />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.TRANSACTIONS}
              element={
                <ProtectedRoute>
                  <Transactions />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
          </Routes>
        </WalletProvider>
      </AuthProvider>
    </Router>
  )
}

export default App
