import axiosInstance from "./axiosInstance"
import { API_ENDPOINTS } from "../utils/constants"

export const youtubeAPI = {
  // Get video metadata from backend
  getVideoInfo: async (url) => {
    const response = await axiosInstance.get(API_ENDPOINTS.YOUTUBE.INFO, {
      params: { url },
    })
    return response.data
  },

  // Get direct download link
  getDirectDownloadUrl: (url, quality = "1080p", format = "mp4") => {
    const base = axiosInstance.defaults.baseURL || ""
    const endpoint = API_ENDPOINTS.YOUTUBE.DOWNLOAD
    return `${base}${endpoint}?url=${encodeURIComponent(url)}&quality=${encodeURIComponent(quality)}&format=${encodeURIComponent(format)}`
  },

  // Stream & download video file as blob
  downloadVideo: async (url, quality = "1080p", format = "mp4", onDownloadProgress = null) => {
    try {
      const response = await axiosInstance.get(API_ENDPOINTS.YOUTUBE.DOWNLOAD, {
        params: { url, quality, format },
        responseType: "blob",
        onDownloadProgress,
      })

      // Extract filename from Content-Disposition header if available
      let filename = `youtube_video_${quality}.${format}`
      const disposition = response.headers["content-disposition"]
      if (disposition) {
        const filenameMatch = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/)
        if (filenameMatch) {
          filename = decodeURIComponent(filenameMatch[1] || filenameMatch[2])
        }
      }

      // Trigger browser download
      const blob = new Blob([response.data], {
        type: format === "mp3" ? "audio/mpeg" : "video/mp4",
      })
      const downloadUrl = window.URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = downloadUrl
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(downloadUrl)

      return { success: true, filename }
    } catch (err) {
      // If error payload is wrapped in a Blob because of responseType: 'blob'
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text()
          const json = JSON.parse(text)
          if (json?.error) {
            err.message = json.error
          }
        } catch {
          // not JSON
        }
      }
      throw err
    }
  },
}
