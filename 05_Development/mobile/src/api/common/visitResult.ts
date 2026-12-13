// The "Kết quả khám bệnh" PDF of a completed visit (UC-27): GET /api/v1/appointments/{id}/result.pdf.
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'
import { ApiError, apiUrl, authHeaders } from '../client'

/**
 * Downloads the PDF to the app's cache and opens it: the phone's preview (Quick Look on iOS, a PDF app on Android),
 * or the share sheet (Zalo, mail, save to Files) when no preview is available. On the web build a new tab opens.
 */
export async function openVisitResultPdf(appointmentId: number): Promise<void> {
  const url = apiUrl(`/api/v1/appointments/${appointmentId}/result.pdf`)
  if (Platform.OS === 'web') {
    const response = await fetch(url, { headers: authHeaders() }).catch(() => {
      throw new ApiError(0, 'NETWORK_ERROR')
    })
    if (!response.ok) throw new ApiError(response.status, response.status === 404 ? 'APPOINTMENT_NOT_FOUND' : 'UNKNOWN_ERROR')
    window.open(URL.createObjectURL(await response.blob()), '_blank')
    return
  }

  let file: File
  try {
    file = await File.downloadFileAsync(url, new File(Paths.cache, `ket-qua-kham-${appointmentId}.pdf`), {
      headers: authHeaders(),
      idempotent: true,
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR')
  }
  // An error answer is JSON, not a PDF: the file then starts with "{".
  if (file.size < 5 || file.bytesSync().subarray(0, 1)[0] === 0x7b) {
    file.delete()
    throw new ApiError(404, 'APPOINTMENT_NOT_FOUND')
  }
  if (await file.canPreview().catch(() => false)) {
    await file.preview()
    return
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Kết quả khám bệnh' })
}
