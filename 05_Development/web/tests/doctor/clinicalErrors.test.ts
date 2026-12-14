import { describe, expect, it } from 'vitest'
import { ApiError } from '../../src/api/client'
import { getMedicalRecordErrorMessage, getPrescriptionErrorMessage } from '../../src/doctor/clinicalErrors'
import { errorMessage } from '../../src/i18n/context'
import { vi as messages } from '../../src/i18n/vi'

describe('module-local clinical conflict messages', () => {
  it.each([
    ['DUPLICATE_MEDICINE', 'Đơn thuốc có thuốc bị trùng. Vui lòng kiểm tra lại danh sách thuốc.'],
    ['MEDICINE_NOT_AVAILABLE', 'Thuốc không còn trong danh mục được phép kê. Vui lòng chọn lại.'],
    ['PRESCRIPTION_MEDICINE_UNRESOLVED', 'Có thuốc cũ chưa xác định trong đơn đang dùng cùng thời gian. Hãy chọn lại thuốc từ danh mục ở đơn đó trước.'],
    ['PRESCRIPTION_END_DATE_TOO_EARLY', 'Hiệu lực đến phải bằng hoặc sau ngày dùng cuối của tất cả thuốc trong đơn.'],
    ['MEDICINE_ALREADY_PRESCRIBED', 'Thuốc đã có trong một đơn đang dùng khác của bệnh nhân.'],
    ['PRESCRIPTION_NOT_ACTIVE', 'Đơn thuốc không còn ở trạng thái đang dùng, không thể sửa hoặc dừng lại.'],
    ['PRESCRIPTION_DIAGNOSIS_LOCKED', 'Chẩn đoán của đơn thuốc không được thay đổi tại đây.'],
    ['PRESCRIPTION_START_DATE_LOCKED', 'Đơn đã bắt đầu hoặc đã có cữ đã uống/bỏ lỡ, không thể đổi ngày bắt đầu.'],
    ['PRESCRIPTION_ITEM_LOCKED', 'Tên thuốc và đơn vị của thuốc đã kê không được thay đổi. Hãy tải lại đơn để kiểm tra.'],
    ['APPOINTMENT_CANCELLED', 'Buổi khám đã bị hủy, không thể kê đơn thuốc.'],
    ['APPOINTMENT_NOT_READY_FOR_PRESCRIPTION', 'Cần check-in hoặc hoàn tất buổi khám trước khi kê đơn thuốc.'],
    ['CONFLICT', 'Không thể thực hiện thao tác với trạng thái dữ liệu hiện tại.'],
  ])('shows a specific Vietnamese prescription message for %s', (code, expected) => {
    expect(getPrescriptionErrorMessage(new ApiError(409, code))).toBe(expected)
  })

  it('explains duplicate active chronic conditions without suggesting a reload', () => {
    expect(getMedicalRecordErrorMessage(new ApiError(409, 'DUPLICATE_CHRONIC_CONDITION')))
      .toBe('Bệnh mạn tính này đang được theo dõi rồi.')
  })

  it('uses a neutral medical-record message for a legacy generic conflict', () => {
    expect(getMedicalRecordErrorMessage(new ApiError(409, 'CONFLICT')))
      .toBe('Không thể thực hiện thao tác với trạng thái dữ liệu hiện tại.')
  })

  it.each([
    [401, 'UNAUTHENTICATED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [400, 'VALIDATION_ERROR'],
    [0, 'NETWORK_ERROR'],
    [500, 'INTERNAL_ERROR'],
    [409, 'FUTURE_UNKNOWN_CODE'],
  ])('leaves unrelated error %s/%s to the existing fallback', (status, code) => {
    const err = new ApiError(status, code)
    expect(getPrescriptionErrorMessage(err)).toBeNull()
    expect(getMedicalRecordErrorMessage(err)).toBeNull()
  })

  it.each([new Error('Client-side error'), null, undefined, { code: 'DUPLICATE_MEDICINE' }])(
    'does not interpret non-API values as business errors: %s',
    (err) => {
      expect(getPrescriptionErrorMessage(err)).toBeNull()
      expect(getMedicalRecordErrorMessage(err)).toBeNull()
    },
  )

  it('preserves field validation messages through the existing fallback', () => {
    const err = new ApiError(400, 'VALIDATION_ERROR', { frequencyNote: 'must not be blank' })
    const t = (key: keyof typeof messages) => messages[key]

    expect(getPrescriptionErrorMessage(err) ?? errorMessage(t, err))
      .toBe('Nội dung ghi chú đang trống hoặc dài quá 4000 ký tự.')
    expect(getMedicalRecordErrorMessage(err) ?? errorMessage(t, err))
      .toBe('Nội dung ghi chú đang trống hoặc dài quá 4000 ký tự.')
  })
})
