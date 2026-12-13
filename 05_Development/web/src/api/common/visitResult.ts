// The "Kết quả khám bệnh" PDF of a completed visit (UC-27): GET /api/v1/appointments/{id}/result.pdf.
import { apiBlob } from '../client'

export function fetchVisitResultPdf(appointmentId: number): Promise<Blob> {
  return apiBlob(`/api/v1/appointments/${appointmentId}/result.pdf`)
}

/**
 * Opens the PDF in a new browser tab, where the doctor can read, print or save it. The tab is opened before the
 * download so the browser does not block it as a pop-up.
 */
export async function openVisitResultPdf(appointmentId: number): Promise<void> {
  const tab = window.open('', '_blank')
  try {
    const url = URL.createObjectURL(await fetchVisitResultPdf(appointmentId))
    if (tab) {
      tab.location.href = url
    } else {
      // Pop-ups blocked: save the file instead of leaving the page.
      const link = document.createElement('a')
      link.href = url
      link.download = `ket-qua-kham-${appointmentId}.pdf`
      link.click()
    }
    // The tab keeps its own copy once loaded.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    tab?.close()
    throw error
  }
}
