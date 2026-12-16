# Medical Record and Chronic Conditions — Final Design

## Source and decision

The owner's supplied `Benh-an-Ngoai-tru-chung.doc`, marked `MS: 15/BV-01`, is the structural and visual reference for this change. Its attachment is at:

`/home/suzune/.t3/userdata/attachments/60b432c2-0e21-4d64-bf58-c72cc8bf7d92-99366b8b-2ce2-4349-abfe-dd5f19dd64a9-doc.doc`

Keep the attachment outside the repository. Read and render it for comparison; do not substitute a different downloaded form. Preserve its content rather than the accidental trailing blank page of a Word conversion.

The owner relayed the mentor's requirement: keep the supplied form intact, and leave unsupported or missing information empty. This supersedes the omission, shortened numbering, fixed referral, and missing-value placeholder rules in `2026-12-14-medical-record-pdf-design.md`. Existing access rights, history editing, chronic-condition management and PDF delivery rules still apply.

## Approved screens and navigation

The final Doctor patient-detail tab order is `Tổng quan`, `Hồ sơ y tế`, `Bệnh mạn tính`, `Đơn thuốc`, `Kết quả khám`, `Chỉ số sinh tồn`. The new tab key is `conditions`, persisted through the existing `?tab=conditions` convention. Preserve all existing keys and the separate Staff tab list; this change adds no Staff or Mobile screen.

| Surface | Final behavior |
| --- | --- |
| Medical record tab | Full read-only outpatient form, a pencil beside `2. Tiền sử bệnh` opening the history/allergy modal, and `Xem / In PDF` at the top right. Keep 24px between the lightweight action row and form; no repeated record title or enclosing toolbar card. Remove the chronic-condition management list and its add/edit controls from this tab. |
| History/allergy dialog | Rename the action/title to `Cập nhật tiền sử và dị ứng`. Keep the existing editable `Dị ứng` and `Các chẩn đoán trước đây` fields; do not add unsupported Word fields as inputs. Preserve other record values when submitting. |
| Chronic conditions tab | Table with `Tên bệnh`, `Ngày chẩn đoán`, `Mức độ`, `Trạng thái`, `Thao tác`; show notes below the condition name. Add `Thêm bệnh` and row-level `Sửa`. Show total, Active and Resolved counts across the full list. Retain five-item pagination when needed. |
| Add-condition dialog | Name and diagnosis date required; severity defaults to `Nhẹ`; notes optional. No status input; creation remains Active. Actions `Hủy`, `Lưu bệnh mạn tính`, and close. |
| Edit-condition dialog | Existing values, nullable legacy diagnosis date, severity, notes, plus status `Đang theo dõi` / `Đã ổn định` for stored Active / Resolved. Actions `Hủy`, `Cập nhật`, and close. No delete action. |
| Exported PDF | Full source form and supplementary known data, including every chronic condition, regardless of which table page was viewed. A management-table pagination limit never truncates the export. |

Retain current Web font, navy sidebar/green Doctor profile block, background, white cards, blue primary buttons, underlined tabs, chips and modal styles. The new table comes from the approved mockup; no new design system or external UI library.

Approved visual references (synthetic data only):

- `/home/suzune/.t3/userdata/artifacts/ecare-outpatient-full-form-20261216/preview.html`
- `/home/suzune/.t3/userdata/artifacts/ecare-outpatient-full-form-20261216/outpatient-filled.pdf`
- `/home/suzune/.t3/userdata/artifacts/ecare-chronic-condition-tab-20261216/chronic-tab.html`

The mockup scenario buttons and local-only save note are review controls, not production UI. No extra search/filter workflow is introduced. The three-page sample demonstrates layout; actual page count follows content, not a fixed three-page cap.

## Required outcome

Both the read-only form on the Doctor Medical Record page and the exported PDF retain all source headings, numbered fields, subfields, boxes, signature spaces and the records/films handover table. Values may be blank; labels and writing space remain.

Use the source wording, including `II. LÝ DO VÀO VIỆN`, and preserve its numbering except for the owner's explicit mockup revision on 2026-12-16: put `13. Số điện thoại người bệnh` on the left and unnumbered CCCD on the right, after I.12; move the referring diagnosis below that row and number it I.14. Preserve `MS: 15/BV-01` as the template identifier, not a newly generated record number. Keep the name/address and phone fields in I.11. Known CCCD is printed as continuous digits; missing phone/CCCD values are blank.

Blank means no clinical value, replacement dash, `Không có`, `Chưa ghi nhận`, or preselected answer, with one owner-approved exception: I.14 displays `Không có`, checks `2. Tự đến`, and leaves `1. Y tế` unchecked in both populated and empty mockups. Keep the I.14 label, `Không có` value and both referral choices on one horizontal line in Web and PDF; the value follows its label without a line break. These are presentation defaults, not newly stored patient data. This revision supersedes the prior blank-referral/unchecked-referral rule only. Dotted writing lines and empty boxes remain visible elsewhere. A data-loading failure is an error, not an empty medical record; preserve loading/error/retry states and do not export a silently incomplete PDF after a failed required read.

## Complete source inventory

| Source area | Required content |
| --- | --- |
| Header | TT Y tế: Chăm Sóc Sức Khỏe Người Cao Tuổi, Bệnh viện, title, KHOA, form code, Số ngoại trú, Số lưu trữ |
| I.1–6 | Name in capitals; date of birth boxes and age; sex choices; occupation; ethnicity; foreign nationality |
| I.7–10 | Address and administrative-code boxes; workplace; payment/insurance choices; insurance validity and insurance-number boxes |
| I.11–14 | Emergency contact name/address and phone; actual arrival time; patient phone/CCCD row at I.13; referring diagnosis and Y tế/Tự đến choices at I.14 |
| II | Reason for attendance, retaining the original heading |
| III.1–2 | Disease history; personal history; family history |
| IV.1–3 | General examination; organ examination; paraclinical summary; pulse, temperature, blood pressure, breathing rate and weight |
| IV.4–7 | Initial diagnosis; treatment/care already given; discharge diagnosis and code boxes; outpatient treatment start/end dates |
| First signature area | Date, hospital director and examining doctor, with writing/signature space |
| TỔNG KẾT BỆNH ÁN 1–6 | Disease course; useful paraclinical results; discharge main/associated diagnoses with four blank code boxes each; treatment methods; condition on discharge; further treatment/regimen |
| Closing area | Dated treating-doctor signature, records/films table (X-quang, CT Scanner, Siêu âm, Xét nghiệm, Khác, Toàn bộ hồ sơ), giver and receiver |

## Mapping rules

- By the owner's approved section-order revision, display the supplementary information immediately after IV. Examination and place the complete Summary section last on Web and PDF, including its records-handover table and closing signatures.
- Use current authorized patient/profile data for name, birth date, sex, address and CCCD. Do not split the free-text address into guessed wards/districts or derive administrative codes. Preserve an unsplit address in the address writing area and leave unsupported subfields empty.
- Select the latest `Completed` appointment by `scheduledStart DESC, appointmentId DESC`, as today. Use its actual check-in time, reason, symptoms and diagnosis for their matching arrival/reason/history/initial-diagnosis fields. Draft/future visits must not supply values.
- Occupation, ethnicity, foreign nationality, workplace, insurance/payment status, paraclinical results, discharge status/diagnoses/codes, episode dates, director identity and records-handover counts have no dedicated current source. Retain their fields empty. Use only the explicitly approved presentation defaults for referring information. An Active patient is not a discharge outcome; a prescription interval is not a treatment-episode interval.
- By the owner's approved header revision, show `TT Y tế: Chăm Sóc Sức Khỏe Người Cao Tuổi` and map `KHOA` to the selected completed visit's examining doctor specialty on Web and PDF. This is a presentation mapping, not a new department field in storage. Missing visit/specialty leaves `KHOA` blank; do not borrow the responsible doctor's specialty.
- Retain the full saved address, health background and clinical findings. Where a saved free-text value cannot safely be assigned to a narrower source subfield, present it as supplementary information within the matching section; do not discard it or split it by guessing. In particular, do not guess personal versus family history, general versus organ findings, or main versus associated diagnoses. Preserve legacy emergency-contact data in storage for its other consumers.
- The owner's subsequent I.11 correction is specified in `2026-12-16-medical-record-primary-contact-design.md`: exactly one Accepted primary family link supplies name/address/phone through optional Doctor-only `MedicalRecordResponse.primaryFamilyContact`. Web and PDF consume this same value; missing/ambiguous links or missing parts stay blank, and lookup failures remain errors. Do not parse or fall back to legacy emergency-contact text or the patient's own phone/address. Existing profile/clinical access rules remain unchanged.
- Add optional vitals to `latestCompletedVisit`, read only from a `VitalReading` belonging to both the selected appointment and this patient. Return pulse, systolic/diastolic pressure, temperature, SpO2 and measurement time from one row; partial values stay partial. No fallback to another visit, a watch sample or `LiveStore` to fill a missing examination value.
- Retain the watch endpoint for its other consumers, but do not fetch or render a separate latest-watch block in the medical-record tab or PDF. Fill the weight field from `MedicalRecord.weightKg` when available. By the owner's approved mockup revision, place SpO2 (%) directly below pulse in the Web/PDF metric box, omit measurement-time and saved-weight notes below it, and remove the duplicate visit SpO2 supplementary field. Breathing rate stays blank.
- Preserve known conclusion, advice, proposed re-examination date, examining-doctor identity, selected-visit prescription lines and every chronic condition in supplementary areas. Do not relabel them as formal discharge findings or a director's signature. Use Vietnamese severity labels without rewriting stored codes.

## Implementation boundaries

Use the current Java 21/Spring Boot, OpenHTMLtoPDF/PDFBox and embedded Liberation Serif fonts. Retain the source layout, boxes and writing space with XHTML/CSS; no new production Word conversion service or PDF library. Long content may continue onto additional A4 pages without losing later sections or breaking signature/table content.

The screen uses the same field/source decisions. History/allergy editing stays in its existing modal, opened by an icon-only pencil beside `2. Tiền sử bệnh`; use the accessible name and tooltip `Cập nhật tiền sử và dị ứng`, preserve disabled authorization/save states, and hide the icon for printing. Chronic-condition management and its pagination move to the dedicated tab. Known chronic-condition information remains as read-only supplemental content in the full form and PDF. Unsupported fields do not become editable inputs. Existing successful responses and error envelopes retain their routes/statuses. The optional Doctor-only visit-vitals object is additive and must be populated consistently after GET and PUT. Family readers do not gain internal visit details.

No DB/schema/Flyway change, new clinical input workflow, appointment/prescription business-rule change, Mobile change, database reset, automatic commit or push is included. Rendering the production PDF must use supported XHTML/CSS table/block layouts with the existing Java renderer; do not copy the Chromium mockup's Grid/Flex CSS into OpenHTMLtoPDF unverified.

## Storage, API and version impact

This conclusion is based on repository migrations/entities/contracts inspected on 2026-12-16. Planning did not connect to, reset or migrate any database; the deployed database's applied Flyway history is not asserted.

| Requirement | Existing storage/contract | Required change |
| --- | --- | --- |
| Separate chronic-condition tab and table | V1 `ChronicCondition`: `condition_name`, `diagnosed_date`, `severity`, `notes`, `status`, `medical_record_id`, `created_by` | Reuse existing rows, foreign key and CRUD; no new table, column or data copy. |
| Patient history/allergies/weight | V1 `MedicalRecord`: `allergies`, `past_diagnoses`, `weight_kg` | Existing update endpoint; no new storage. |
| Patient phone/CCCD | `User.phone`, V7 `User.CCCD` and current patient-profile DTO | Reorder/relabel presentation only. |
| Examination pulse/BP/temperature/SpO2 | V1 `VitalReading`, V9 `appointment_id`; entity/repository already present | Add an optional Doctor visit-vitals DTO; no new metric columns or ingestion change. |
| Word fields without stored sources | No source for occupation/insurance, formal discharge/summary/handover information or respiratory rate | Display blank labels/boxes/writing spaces only. No inputs or persistence are added. |
| I.14 defaults | No new source | Display `Không có` and checked `Tự đến`; do not persist them. |

Reuse `GET /api/v1/patients/{patientId}/medical-record` and its `chronicConditions` list, `POST /api/v1/patients/{patientId}/chronic-conditions`, and `PUT /api/v1/chronic-conditions/{conditionId}`. No new chronic-condition list endpoint is needed. Each tab loads the current patient through the existing API and refetches when remounted; no global cache or duplicate backing store is introduced. After a condition save, returning to the medical-record tab and exporting must reflect the saved server data.

`latestCompletedVisit.vitals` is an optional additive response field; keep `/api/v1`, existing payload/error shape and CRUD contracts. Current view permissions include the responsible Doctor, an authorized examining Doctor, and accepted Family according to existing services; only the responsible Doctor changes history/conditions. Do not expand Family or Staff access to internal visit notes. Preserve existing audits and transactional writes, active-name duplicate checks and legacy severity values.

The checkout's latest migration file is `V19__medication_reminder_slots.sql`. This plan allocates no V20, changes no applied migration, and requires no reset, data rewrite, dependency update or package-version bump. If implementation uncovers a genuine storage need, first present the proposed fields/tables, migration impact and version coordination to the owner for review. Do not reserve a number or run DDL before that review. Making currently blank Word fields editable/persistent is a separate scope and may require a new migration.

## Acceptance

1. Empty/no-record/no-visit fixtures retain every source field and both major form parts, with blank answers and unchecked unknown choices except the owner-approved I.14 defaults.
2. Complete fixtures fill only supported, correctly attributed values; CCCD remains unnumbered beside I.13 patient phone, followed by I.14 referring diagnosis. All other source numbers remain unchanged.
3. Page and actual PDF agree on selection, missing values, I.14 presentation defaults and supplementary information. No invented discharge facts appear.
4. Long Vietnamese data, all chronic conditions and lengthy medication lists remain readable across page boundaries, with the closing handover/signature fields still present.
5. Existing editing, authorization, audited export and browser PDF-opening behavior remain intact.
6. The new `conditions` tab loads directly from its query-string URL, keeps working after refresh and tab changes, and does not change Staff navigation. Its table, counts and five-item pagination include both Active and Resolved records.
7. Add/edit dialogs preserve current validation, duplicate checks, raw legacy severity on unrelated edits, error feedback, focus behavior and server authorization. No-record patients can add their first condition through the existing POST without a preliminary destructive record update.
8. Missing/null condition lists produce an empty state only after a successful read; load failures and denied access remain errors with retry rather than a fabricated empty record. Patient changes or closed dialogs cannot apply stale results to another patient.
9. A successful add/edit is visible on re-entry to the medical-record tab and in a fresh full PDF; every condition is exported even when the table has multiple pages. No schema/migration/package-version change is introduced.

## Implementation clarifications

The form accepts optional existing `Prescription[]` data for the prescribed-medicine supplement. The parent loads the existing patient-prescriptions endpoint and filters the selected patient/appointment and current items. Failures remain visible with retry instead of a fabricated empty result. No new endpoint/storage or broader prescribing access is introduced.

Preserve examining-doctor read access even when the separate profile endpoint denies administrative data. Show its explicit error and leave unavailable administrative values empty, keep history editing disabled, and retain the authorized clinical view and server PDF action. PDF authorization/data loading occurs independently on the server; a failed medical-record read still blocks export.
