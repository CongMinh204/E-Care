> Superseded on 2026-12-16: omission/shortened numbering/default-value layout is replaced by `2026-12-16-outpatient-full-form-design.md`. Follow the complete form, I.13/I.14 exception and separate chronic-condition management tab there; original access/export safeguards still apply.

# Doctor Medical Record and PDF Design

## Approved outcome

Complete the Doctor Medical Record tab using existing saved data, and add an authenticated PDF export that opens in a new browser tab. Keep the current medical-record visual style and all other patient tabs.

Design references, relative to the repository root:
- `.superpowers/artifacts/medical-record-final/preview.html`: accepted screen and PDF comparison.
- `.superpowers/artifacts/medical-record-screen/mockup.template.html`: screen layout and controls.
- `.superpowers/artifacts/medical-record-pdf/output/pdf/benh-an-ngoai-tru-mockup.pdf`: accepted PDF appearance, including the final removal of the two inline doctor-name rows.
- The supplied outpatient-record Word form is a visual reference; unsupported sections are omitted rather than recreated as empty forms.

These artifacts contain synthetic data. Production must read saved SQL data and must not copy the names, measurements, diagnoses or treatment text from the prototypes.
The preview-only screen/PDF comparison switches and local fake persistence are not product controls; integrate the feature into the existing Medical Record tab.

## Screen

1. Keep administrative information, patient code, responsible doctor, existing edit dialogs, chronic-condition pagination and the current patient navigation.
2. Replace the fixed `Khoa: Chưa ghi nhận` line with `Chuyên khoa`, from the Doctor attached to the latest completed appointment. Hide it when that source is absent.
3. Select the latest appointment with status exactly `Completed`, ordered by `scheduledStart DESC, appointmentId DESC`. The selected visit may belong to another treating doctor. Never substitute the logged-in or responsible doctor.
4. Show the saved booking reason, symptoms/history, clinical findings, diagnosis, conclusion/treatment direction, patient advice and suggested re-examination date from that one appointment. Identify its date and examining doctor. These values are read-only here.
5. Group symptoms/history, patient health background, allergies and previous diagnoses under the accepted `Hỏi bệnh` layout. `Cập nhật hồ sơ` continues to edit only the currently supported history fields; appointment notes are edited in the existing examination flow.
6. Preserve the latest-vitals SQL endpoint, polling and original measurement timestamp. Show only heart rate and SpO2. A latest measurement is not claimed to be a measurement taken during the selected visit.
7. Keep chronic conditions as a separate section. Do not derive a disease course from a condition's name, diagnosis date or notes.
8. Omit empty newly added visit rows. When no completed appointment exists, show one concise empty state and retain general patient information and chronic conditions. Retain distinct loading, missing-record, permission and network-error states.
9. Keep the owner-approved fixed referral presentation: `Chẩn đoán của nơi giới thiệu: Không có`, with `Tự đến` selected. This does not create a new stored referral field.
10. Use literal Vietnamese for new UI labels and local clinical error mapping; no new i18n keys.

## Data and authorization

- Add a single optional `latestCompletedVisit` object to the medical-record response. Preserve the existing `appointments` array and its contract for other tabs.
- Include the new clinical object only for an authorized Doctor. Existing Family medical-record readers must not gain the Doctor's internal symptoms/history through this additive response change.
- Reuse `PatientAccessService.requireCanViewMedicalRecord` for record access. Preserve current mutation permissions. A patient's responsible doctor and an examining doctor remain distinct roles in the presentation.
- The new PDF is for the Doctor screen: require a Doctor profile and existing medical-record access. Do not widen the PDF to additional roles in this change.
- GET and PUT medical-record responses must populate the new object consistently, so saving history cannot remove the selected visit from the UI.
- No new database columns, migrations, environment variables or provider services are needed.

## PDF

- Add `GET /api/v1/patients/{patientId}/medical-record.pdf`, returning `application/pdf`, with inline disposition and a filename `benh-an-ngoai-tru-{patientId}.pdf`. Errors retain the standard JSON error envelope and HTTP status.
- Create the document on request from saved data. Do not accept clinical document content from the browser or persist generated files.
- Match the approved A4 paper appearance: black serif type, clear section headings, aligned labels, a compact medication table and a final signature area. Keep `Lý do đi khám`, not `Lý do vào viện`; remove `(In hoa)`.
- Show `Chuyên khoa` from the selected visit's Doctor. Omit the inline `Bác sĩ phụ trách: ...` administrative row and the inline `Bác sĩ khám: ...` examination-heading row. Keep the examining doctor's name only in the final signature block.
- Include available administrative information, referral defaults, reason, symptoms/history, health background, allergies, previous diagnoses, chronic conditions, clinical findings, diagnosis, latest heart rate/SpO2 with measurement time, selected-visit medications, conclusion, advice and suggested re-examination date.
- Export every stored chronic condition, independent of the UI's current pagination. Render available details without inventing clinical summaries.
- Medication rows come only from prescriptions associated with the selected appointment. Preserve canonical stored names, current item versions, dosage, unit, times, instructions, prescription start date and inclusive per-item end date. Do not substitute all active prescriptions belonging to the patient.
- Omit absent optional values/sections, including the medicine table when no medicines exist. For an existing record without a completed visit, export available general data without visit-specific dates, specialty or a fabricated examining-doctor signature.
- Contact data is currently a single free-text `Patient.emergencyContact` field. Preserve it. When it explicitly contains the literal `Điện thoại:`, split once at that label into spaced contact/telephone columns; otherwise render it full-width. Never infer a family contact or reuse the patient's phone as an emergency phone.
- Use the latest saved vital row at export time, with its original timestamp. Do not combine different rows to fill missing metrics, print zero readings, or fall back to LiveStore.
- Escape all stored text before building XHTML. Let long content span multiple A4 pages; repeat table headers and keep the signature block together. Do not promise that every real record will fit on one page.
- Reuse OpenHTMLtoPDF/PDFBox and the existing font-loading policy. The prototype's Python/ReportLab renderer is not a production dependency.
- Record `EXPORT_MEDICAL_RECORD` for a successful generated document. Existing read-access audit entries remain legitimate; do not record a successful export after an access or rendering failure.

## Browser behavior

The new button follows the existing visit-result PDF behavior: reserve a new browser tab during the click, fetch the PDF using the existing Bearer-authenticated client, navigate that tab to a Blob URL, and allow native browser viewing/printing/downloading. Do not show a PDF modal, put JWTs in URLs, or create a public permanent download link. Close the reserved tab on a failed request; keep the existing download fallback when a new tab is blocked.

## Explicit exclusions

No changes to the Doctor appointment-entry form, appointment completion, prescription editing rules, Mobile, calls, notifications, DB schema, other patient tabs or global layout. Do not commit, push or start new branch integrations without owner approval.
