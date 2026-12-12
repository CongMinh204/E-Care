/* eslint-disable no-unused-expressions -- Executed by the Playwright browser harness. */
async (browserPage) => {
  const context = await browserPage.context().browser().newContext({
    viewport: { width: 1440, height: 1100 }, timezoneId: 'America/New_York',
  });
  const page = await context.newPage();
  await page.clock.install({ time: new Date('2026-12-11T17:30:00Z') });
  page.setDefaultTimeout(6000);
  const checks = [];
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  const medicine = (id, name, strength) => ({
    medicineId: id, innName: name, brandName: null, viName: null, strength,
    defaultUnit: 'Viên', route: 'Uống', displayName: `${name} ${strength}`,
  });
  const catalog = [medicine(1, 'Amlodipine', '5mg'), medicine(2, 'Losartan', '50mg'), medicine(3, 'Metformin', '500mg'),
    ...Array.from({ length: 30 }, (_, index) => medicine(10 + index, `Catalog medicine ${10 + index}`, '1mg'))];
  const item = (id, medicineId, name, extra = {}) => ({
    itemId: id, medicineId, medicineName: name, current: true, dosage: '5', unit: 'mg',
    frequencyPerDay: 2, scheduleTimes: '08:15,20:45', durationDays: 7,
    instructions: 'Dữ liệu giả, uống sau ăn', ...extra,
  });
  let prescriptions = [
    { prescriptionId: 28, patientId: 1, doctorId: 4, doctorName: 'Test Doctor', appointmentId: 11,
      diagnosis: 'Tăng huyết áp', startDate: '2026-12-12', endDate: '2027-01-10', notes: 'Theo dõi hằng ngày',
      status: 'Active', startDateEditable: false, items: [item(281, 1, 'Amlodipine 5mg'), item(282, 2, 'Losartan 50mg')] },
    { prescriptionId: 26, patientId: 1, doctorId: 4, doctorName: 'Test Doctor', appointmentId: 10,
      diagnosis: 'Đái tháo đường', startDate: '2026-12-01', endDate: null, notes: null,
      status: 'Active', items: [item(261, 3, 'Metformin 500mg', { dosage: '1', unit: 'Viên', durationDays: 30 })] },
    { prescriptionId: 24, patientId: 1, doctorId: 4, doctorName: 'Test Doctor', appointmentId: 9,
      diagnosis: 'Đơn đã dừng', startDate: '2026-11-20', endDate: '2026-11-25', notes: 'Stopped history note',
      status: 'Cancelled', items: [item(241, 1, 'Historical current name'),
        item(240, null, 'Historical retired name', { current: false, dosage: '2.5', scheduleTimes: '06:45' })] },
    { prescriptionId: 23, patientId: 1, doctorId: 4, doctorName: 'Test Doctor', appointmentId: 8,
      diagnosis: 'Đơn hoàn thành', startDate: '2026-11-01', endDate: '2026-11-30', notes: null,
      status: 'Completed', items: [item(231, 2, 'Losartan 50mg')] },
  ];
  let adherenceStatus = 200;
  let listStatus = 200;
  let catalogStatus = 200;
  let writeStatus = 200;
  let writeFieldErrors;
  let detailStatus = 200;
  let recordStatus = 200;
  let nextItemId = 500;
  let noCompleted = false;
  let heldWrite;
  let deferWrite = false;
  let heldAdherence;
  let deferAdherence = false;
  let heldDetail;
  let deferDetail = false;
  function check(condition, label) {
    if (!condition) throw new Error(label);
    checks.push(label);
  }
  await context.addInitScript(() => localStorage.setItem('ecare.token', 'fake-test-token'));
  await context.route('**/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    requests.push({ path, query: url.search, method: request.method(), body: request.postData() });
    let status = 200;
    let payload = {};
    if (path === '/api/v1/auth/me') {
      payload = { userId: 4, fullName: 'Test Doctor', role: 'DOCTOR', phone: '0900000000', email: null };
    } else if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 };
    else if (/^\/api\/v1\/patients\/\d+$/.test(path)) {
      payload = { patientId: Number(path.split('/').pop()), userId: 8, patientCode: 'TEST-P001',
        fullName: 'Nguyễn Văn An', phone: '0900009001', gender: 'Male', dateOfBirth: '1952-01-01',
        status: 'Active', responsibleDoctorId: 4, responsibleDoctorName: 'Test Doctor' };
    } else if (path.endsWith('/medical-record')) {
      status = recordStatus;
      payload = { appointments: [11, 10, 9, 8].map((id, index) => ({ appointmentId: id, doctorId: 4,
        doctorName: 'Test Doctor', scheduledStart: `2026-12-${String(10 - index).padStart(2, '0')}T08:00:00`,
        scheduledEnd: `2026-12-${String(10 - index).padStart(2, '0')}T08:30:00`, status: 'Completed' })) };
    } else if (path.endsWith('/medication-adherence')) {
      status = adherenceStatus;
      const all = url.searchParams.get('allTime') === 'true';
      const seven = url.searchParams.get('from') === '2026-12-06T00:00:00';
      payload = { patientId: 1, from: url.searchParams.get('from') || '2020-01-01T00:00:00',
        to: url.searchParams.get('to') || '2026-12-12T23:59:59', totalDoses: noCompleted ? 4 : all ? 40 : 10,
        takenDoses: noCompleted ? 0 : all ? 24 : seven ? 8 : 6, missedDoses: noCompleted ? 0 : all ? 6 : seven ? 0 : 2,
        pendingDoses: noCompleted ? 4 : all ? 10 : 2, adherenceRate: noCompleted ? 0 : all ? 80 : seven ? 100 : 75 };
      if (deferAdherence) await new Promise(resolve => { heldAdherence = resolve; });
    } else if (path.endsWith('/prescriptions') && path.includes('/patients/')) {
      status = listStatus;
      payload = path.includes('/patients/2/') ? [] : prescriptions;
    } else if (path === '/api/v1/medicines') {
      status = catalogStatus;
      payload = catalog;
    } else if (/^\/api\/v1\/prescriptions\/\d+/.test(path)) {
      const id = Number(path.split('/')[4]);
      const record = prescriptions.find(row => row.prescriptionId === id);
      if (!record) status = 404;
      else if (request.method() === 'PUT' || request.method() === 'PATCH') {
        if (deferWrite) await new Promise(resolve => { heldWrite = resolve; });
        status = writeStatus;
        if (status === 200) {
          if (request.method() === 'PATCH') record.status = 'Cancelled';
          else {
            const body = request.postDataJSON();
            record.items = [...record.items.map(row => ({ ...row, current: false })),
              ...body.items.map(row => ({ ...row, itemId: nextItemId++, current: true }))];
            Object.assign(record, { diagnosis: body.diagnosis, startDate: body.startDate,
              endDate: body.endDate, notes: body.notes });
          }
        }
        payload = record;
      } else {
        status = detailStatus; payload = record;
        if (deferDetail) await new Promise(resolve => { heldDetail = resolve; });
      }
    } else if (path === '/api/v1/watch/dashboard') status = 404;
    else if (path === '/api/v1/doctor/appointments') payload = { items: [] };
    else status = 404;
    await route.fulfill({ status, json: status === 200
      ? { success: true, message: 'Request successful', payload }
      : { success: false, code: status === 409 ? 'PRESCRIPTION_NOT_ACTIVE'
        : status === 400 ? 'VALIDATION_ERROR'
        : path.includes('/watch/') ? 'DEVICE_NOT_ASSIGNED' : 'INTERNAL_ERROR',
        fieldErrors: writeFieldErrors, message: 'Test failure' } });
  });
  async function openTab() {
    await page.goto('http://127.0.0.1:5181/doctor/patients/1', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đơn thuốc', exact: true }).click();
    await page.getByRole('heading', { name: /Các đơn đang dùng/ }).waitFor();
    await page.locator('.dr-rx-card').first().waitFor();
  }
  try {
    await openTab();
    check(await page.getByRole('button', { name: /Tạo đơn|Đơn mới/ }).count() === 0
      && await page.locator('.dr-cols--rx').count() === 0, 'The tab has no create form or old side column');
    check(await page.locator('.dr-rx-card').count() === 2, 'Both Active prescriptions are visible independently');
    const first = page.locator('.dr-rx-card').first();
    check((await first.innerText()).includes('08:15') && (await first.innerText()).includes('20:45'),
      'Stored custom medication times are displayed unchanged');
    check((await first.innerText()).includes('18/12/2026'),
      'Each item final day uses its own seven-day duration, not the prescription end date');
    check((await first.locator('a').first().getAttribute('href')) === '/doctor/appointments/11',
      'The visit link points to the actual prescribing appointment');
    check((await first.innerText()).includes('10/12/2026'),
      'Appointment date is not guessed from prescription startDate');
    await page.screenshot({ path: '/tmp/opencode/ecare-rx-tab-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'Mở danh sách thuốc đơn #26', exact: true }).click();
    await page.getByText('Metformin 500mg', { exact: true }).waitFor();
    check(true, 'Expanding another Active course opens its real medicine rows, not an explanatory popup');
    const firstStats = requests.find(request => request.path.endsWith('/medication-adherence'));
    check(new URLSearchParams(firstStats.query).get('from') === '2026-11-13T00:00:00',
      'Default thirty-day range is clinic-local and inclusive even in a New York browser');
    await page.getByRole('button', { name: '7 ngày', exact: true }).click();
    await page.getByText('100%', { exact: true }).waitFor();
    check(requests.some(request => new URLSearchParams(request.query).get('from') === '2026-12-06T00:00:00'),
      'Seven days sends an explicit six-days-before-today lower bound');
    await page.getByRole('button', { name: 'Tất cả', exact: true }).click();
    await page.getByText('80%', { exact: true }).waitFor();
    check(requests.some(request => new URLSearchParams(request.query).get('allTime') === 'true'
      && !new URLSearchParams(request.query).has('from')),
    'All-time uses the real backend option, not an arbitrary earliest date');
    noCompleted = true;
    await page.getByRole('button', { name: '7 ngày', exact: true }).click();
    await page.getByText('Chưa có dữ liệu', { exact: true }).waitFor();
    check(await page.getByText('0%', { exact: true }).count() === 0,
      'Only Pending doses show no-data rather than clinically misleading zero percent');
    noCompleted = false;
    await page.getByRole('button', { name: '30 ngày', exact: true }).click();
    await page.getByText('75%', { exact: true }).waitFor();
    deferAdherence = true;
    const oldStatsStarted = page.waitForRequest(request => request.url().includes('from=2026-12-06'));
    await page.getByRole('button', { name: '7 ngày', exact: true }).click();
    await oldStatsStarted;
    deferAdherence = false;
    await page.getByRole('button', { name: '30 ngày', exact: true }).click();
    await page.getByText('75%', { exact: true }).waitFor();
    const oldStatsReturned = page.waitForResponse(response => response.url().includes('from=2026-12-06'));
    heldAdherence();
    await oldStatsReturned;
    check(await page.getByText('75%', { exact: true }).count() === 1
      && await page.getByText('100%', { exact: true }).count() === 0,
    'A late statistics response cannot replace the current period');

    const historyRow = page.locator('.dr-rx-history tbody tr').filter({ hasText: '#24' });
    const openHistory = historyRow.getByRole('button', { name: 'Xem chi tiết →', exact: true });
    await openHistory.click();
    let modal = page.getByRole('dialog');
    await modal.getByRole('heading', { name: 'Đơn #24', exact: true }).waitFor();
    await modal.getByText('Historical current name', { exact: true }).waitFor();
    check(await modal.getByRole('textbox').count() === 0 && await modal.getByRole('button', { name: /Sửa|Dừng/ }).count() === 0,
      'Historical prescription detail contains the actual read-only record, not edit controls');
    await modal.getByText('Thuốc đã thay thế hoặc bỏ (1)', { exact: true }).click();
    await modal.getByText('Historical retired name', { exact: true }).waitFor();
    check((await modal.locator('.dr-rx-versions').innerText()).includes('06:45')
      && (await modal.locator('.dr-rx-versions').innerText()).includes('2.5 mg'),
    'Retired item versions remain available with their original dose and schedule');
    check(!(await modal.locator('.dr-rx-versions').innerText()).includes('20/11/2026'),
      'Retired version dates are not invented from a mutable prescription start date');
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    check(await openHistory.evaluate(el => el === document.activeElement), 'Closing detail returns focus to its opener');
    detailStatus = 500;
    await openHistory.click();
    await page.getByRole('button', { name: 'Thử lại chi tiết', exact: true }).waitFor();
    detailStatus = 200;
    await page.getByRole('button', { name: 'Thử lại chi tiết', exact: true }).click();
    await page.getByText('Historical current name', { exact: true }).waitFor();
    check(true, 'A failed detail fetch can retry the same prescription');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: '7 ngày', exact: true }).click();
    await page.getByText('100%', { exact: true }).waitFor();
    catalogStatus = 500;
    await first.getByRole('button', { name: 'Sửa đơn', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.getByRole('heading', { name: 'Sửa đơn #28', exact: true }).waitFor();
    await modal.getByRole('button', { name: 'Thử lại danh mục', exact: true }).waitFor();
    check(await modal.locator('.dr-rx-item-toggle').count() === 2
      && await modal.locator('.dr-rx-item-toggle[aria-expanded="true"]').count() === 0,
    'Every existing medicine initially appears as a collapsed table row');
    check(!(await modal.getByLabel('Chẩn đoán', { exact: true }).isEditable())
      && !(await modal.getByLabel('Ngày bắt đầu', { exact: true }).isEditable())
      && !(await modal.getByLabel('Ngày kết thúc (tự tính)', { exact: true }).isEditable()),
    'Diagnosis, started course date and derived end date cannot be edited');
    await modal.locator('.dr-rx-item-toggle').first().click();
    check(await modal.getByRole('combobox', { name: 'Tên thuốc', exact: true }).count() === 0
      && (await modal.locator('.dr-rx-item-name').first().innerText()).includes('Amlodipine 5mg')
      && !(await modal.getByLabel('Đơn vị', { exact: true }).first().isEditable()),
    'The catalog medicine is displayed once in its row and its original unit is read-only');
    check(await modal.getByText('Tên thuốc và đơn vị đã kê được giữ cố định', { exact: true }).count() === 0,
      'The unwanted locked-name/unit helper sentence is absent');
    const instructions = modal.getByLabel('Hướng dẫn dùng thuốc', { exact: true }).first();
    check(await instructions.evaluate(el => {
      const style = getComputedStyle(el);
      return style.resize === 'none' && style.overflowY === 'auto' && style.minHeight === style.maxHeight;
    }), 'Instructions have a fixed-height internally scrollable textarea with no resize handle');
    await modal.locator('.dr-rx-item-toggle').nth(1).focus();
    await page.keyboard.press('Enter');
    check(await modal.locator('.dr-rx-item-toggle[aria-expanded="true"]').count() === 1
      && await modal.locator('.dr-rx-item-toggle').first().getAttribute('aria-expanded') === 'false',
      'Keyboard opening another medicine closes the previous editor');
    await modal.locator('.dr-rx-item-toggle').nth(1).click();
    await modal.locator('.dr-rx-item-toggle').first().click();
    await modal.getByLabel('Ghi chú đơn thuốc', { exact: true }).fill('Giữ bản nháp khi lỗi');
    check(await modal.getByRole('button', { name: 'Lưu thay đổi', exact: true }).isDisabled(),
      'A catalog failure is explicit and cannot save guessed medicine identities');
    catalogStatus = 200;
    await modal.getByRole('button', { name: 'Thử lại danh mục', exact: true }).click();
    await modal.getByRole('button', { name: 'Lưu thay đổi', exact: true }).waitFor();
    await page.waitForFunction(() => ![...document.querySelectorAll('dialog button')].find(el => el.textContent === 'Lưu thay đổi')?.disabled);
    check(await modal.getByLabel('Ghi chú đơn thuốc', { exact: true }).inputValue() === 'Giữ bản nháp khi lỗi',
      'Catalog retry preserves the entered prescription draft');
    check(await modal.getByLabel('Đơn vị', { exact: true }).first().inputValue() === 'mg'
      && await modal.getByLabel('Giờ uống (HH:mm, cách nhau bằng dấu phẩy)', { exact: true }).first().inputValue() === '08:15,20:45',
    'The real edit form keeps original units and arbitrary stored times');
    await modal.getByLabel('Liều mỗi lần', { exact: true }).first().fill('1/2');
    await modal.getByLabel('Giờ uống (HH:mm, cách nhau bằng dấu phẩy)', { exact: true }).first().fill('06:45,22:10');
    await modal.getByLabel('Số ngày dùng', { exact: true }).first().fill('30');
    check(await modal.getByLabel('Ngày kết thúc (tự tính)', { exact: true }).inputValue() === '2027-01-10',
      'Extending the longest medicine immediately updates the inclusive prescription end date');
    await modal.getByLabel('Số ngày dùng', { exact: true }).first().fill('7');
    await modal.locator('.dr-rx-item-toggle').first().click();
    const editedSummary = await modal.locator('.dr-rx-item-row').first().innerText();
    check(editedSummary.includes('Amlodipine 5mg') && editedSummary.includes('Đã chỉnh sửa')
      && !editedSummary.includes('/lần') && !editedSummary.includes('06:45') && !editedSummary.includes('7 ngày'),
    'Collapsed medicine heading keeps its name and dirty state without a dosage summary');
    await modal.locator('.dr-rx-item-toggle').first().click();
    check(await modal.getByLabel('Liều mỗi lần', { exact: true }).first().inputValue() === '1/2',
      'Collapsing and reopening a medicine preserves its entered draft');
    check(await modal.getByLabel('Ngày kết thúc (tự tính)', { exact: true }).inputValue() === '2026-12-18',
      'The edit header derives its end date from current item durations instead of its old manual end date');
    writeStatus = 409;
    await modal.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await modal.getByRole('alert').waitFor();
    check(await modal.getByLabel('Ghi chú đơn thuốc', { exact: true }).inputValue() === 'Giữ bản nháp khi lỗi',
      'A rejected update retains the form and note instead of silently discarding edits');
    writeStatus = 400;
    writeFieldErrors = { 'items[1].instructions': 'Test validation error' };
    await modal.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'rx-edit-instructions-1');
    check(await modal.locator('.dr-rx-item-toggle').nth(1).getAttribute('aria-expanded') === 'true',
      'Backend field validation opens its exact collapsed medicine and focuses the rejected field');
    writeFieldErrors = undefined;
    writeStatus = 200;
    deferWrite = true;
    const putStarted = page.waitForRequest(request => request.method() === 'PUT');
    await modal.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await putStarted;
    check(await modal.getByLabel('Ghi chú đơn thuốc', { exact: true }).isEditable() === false
      && await modal.getByRole('button', { name: 'Đang lưu...', exact: true }).isDisabled(),
    'A pending update freezes its inputs and blocks repeated submissions');
    await page.keyboard.press('Escape');
    check(await modal.isVisible(), 'Escape cannot dismiss an in-flight prescription update');
    const putReturned = page.waitForResponse(response => response.request().method() === 'PUT');
    deferWrite = false;
    heldWrite();
    await putReturned;
    await modal.waitFor({ state: 'hidden' });
    await page.getByText('Đã cập nhật đơn thuốc.', { exact: true }).waitFor();
    const put = requests.findLast(request => request.method === 'PUT');
    const body = JSON.parse(put.body);
    check(put.path === '/api/v1/prescriptions/28' && body.items[0].dosage === '1/2'
      && body.items[0].unit === 'mg' && body.items[0].scheduleTimes === '06:45,22:10'
      && body.items[0].frequencyPerDay === 2 && body.endDate === '2026-12-18',
    'PUT uses the selected prescription and preserves textual dosage, unit and actual times');
    check(body.items.length === 2 && body.items[0].itemId === 281 && body.items[1].itemId === 282
      && body.items.every(row => row.medicineId && !('current' in row)),
      'Current catalog medicines retain their source item IDs without submitting retired versions');
    check(await page.getByRole('button', { name: '7 ngày', exact: true }).getAttribute('aria-pressed') === 'true',
      'Saving refreshes adherence without resetting the selected period');
    const activeVersions = first.getByRole('button', { name: 'Thuốc đã thay thế hoặc bỏ', exact: true });
    check(await activeVersions.count() === 1,
      'An edited Active prescription keeps a reachable path to its retired medicine versions');
    await activeVersions.click();
    modal = page.getByRole('dialog');
    await modal.getByRole('heading', { name: 'Đơn #28', exact: true }).waitFor();
    await modal.getByText('Thuốc đã thay thế hoặc bỏ (2)', { exact: true }).click();
    const retiredActive = modal.locator('.dr-rx-versions');
    check((await retiredActive.innerText()).includes('5 mg')
      && (await retiredActive.innerText()).includes('08:15')
      && !(await retiredActive.innerText()).includes('12/12/2026'),
    'Active course history shows original dosage and schedule without fabricated version dates');
    check(await modal.getByRole('textbox').count() === 0
      && await modal.getByRole('button', { name: /Sửa|Dừng/ }).count() === 0,
    'Active medicine-version details are read-only for the exact selected prescription');
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    await first.getByRole('button', { name: 'Sửa đơn', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.getByLabel('Ghi chú đơn thuốc', { exact: true }).waitFor();
    await page.screenshot({ path: '/tmp/opencode/ecare-rx-edit-collapsed-desktop.png', fullPage: false });
    const writesBeforeDiscard = requests.filter(request => request.method === 'PUT').length;
    await modal.getByLabel('Ghi chú đơn thuốc', { exact: true }).fill('Chưa lưu');
    await page.keyboard.press('Escape');
    await modal.getByText('Bỏ các thay đổi chưa lưu?', { exact: true }).waitFor();
    check(await modal.getByRole('button', { name: 'Lưu thay đổi', exact: true }).isDisabled()
      && !(await modal.getByLabel('Ghi chú đơn thuốc', { exact: true }).isEditable()),
    'Discard confirmation blocks editing and saving until the doctor chooses to continue');
    await modal.getByRole('button', { name: 'Tiếp tục chỉnh sửa', exact: true }).click();
    check(await modal.getByLabel('Ghi chú đơn thuốc', { exact: true }).inputValue() === 'Chưa lưu',
      'Dismissing a dirty edit requires a decision and can keep the draft');
    await modal.getByRole('button', { name: 'Hủy', exact: true }).click();
    await modal.getByRole('button', { name: 'Bỏ thay đổi và đóng', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    check(requests.filter(request => request.method === 'PUT').length === writesBeforeDiscard,
      'Discarding a draft does not write to the API');

    const second = page.locator('.dr-rx-card').filter({ hasText: 'Đơn #26' });
    await second.getByRole('button', { name: 'Dừng đơn', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.getByRole('button', { name: 'Quay lại', exact: true }).click();
    check(await page.locator('.dr-rx-card').count() === 2, 'Canceling stop leaves both Active prescriptions unchanged');
    await second.getByRole('button', { name: 'Dừng đơn', exact: true }).click();
    writeStatus = 500;
    await modal.getByRole('button', { name: 'Xác nhận dừng đơn', exact: true }).click();
    await modal.getByRole('alert').waitFor();
    check(await page.locator('.dr-rx-card').count() === 2, 'A failed stop never removes the Active prescription optimistically');
    writeStatus = 200;
    deferWrite = true;
    const stopStarted = page.waitForRequest(request => request.method() === 'PATCH');
    await modal.getByRole('button', { name: 'Xác nhận dừng đơn', exact: true }).click();
    await stopStarted;
    check(await modal.getByRole('button', { name: 'Đang dừng...', exact: true }).isDisabled(),
      'A pending stop cannot be submitted twice');
    const stopReturned = page.waitForResponse(response => response.request().method() === 'PATCH');
    deferWrite = false;
    heldWrite();
    await stopReturned;
    await modal.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.querySelectorAll('.dr-rx-card').length === 1);
    check((await page.locator('.dr-rx-card').innerText()).includes('#28')
      && (await page.locator('.dr-rx-history').innerText()).includes('#26'),
    'Stopping moves only its selected course to Cancelled history');
    for (const width of [1024, 720, 360]) {
      await page.setViewportSize({ width, height: 900 });
      check(await page.locator('.dr-rx-page').evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= innerWidth;
      }), `Prescription tab stays inside a ${width}px viewport`);
      check(await page.getByRole('button', { name: 'Sửa đơn', exact: true }).evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= innerWidth;
      }), `Prescription actions remain reachable at ${width}px`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `Only tables, not the whole page, scroll horizontally at ${width}px`);
    }
    await page.getByRole('button', { name: 'Sửa đơn', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.getByLabel('Chẩn đoán', { exact: true }).waitFor();
    await modal.locator('.dr-rx-item-toggle').first().click();
    check(await modal.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight;
    }), 'The real edit dialog fits a 360px screen');
    check(await modal.evaluate(el => el.scrollWidth <= el.clientWidth),
      'Edit fields do not create horizontal scrolling inside the mobile dialog');
    await page.screenshot({ path: '/tmp/opencode/ecare-rx-edit-mobile.png', fullPage: false });
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 1100 });
    adherenceStatus = 500;
    await page.getByRole('button', { name: '30 ngày', exact: true }).click();
    await page.getByRole('button', { name: 'Thử lại thống kê', exact: true }).waitFor();
    check(await page.locator('.dr-rx-card').count() === 1,
      'A statistics failure does not hide the prescription list');
    adherenceStatus = 200;
    await page.getByRole('button', { name: 'Thử lại thống kê', exact: true }).click();
    await page.getByText('75%', { exact: true }).waitFor();
    check(true, 'Statistics retry reloads the selected date window');
    listStatus = 500;
    await page.goto('http://127.0.0.1:5181/doctor/patients/1', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đơn thuốc', exact: true }).click();
    await page.getByRole('button', { name: 'Thử lại danh sách', exact: true }).waitFor();
    await page.getByText('75%', { exact: true }).waitFor();
    check(await page.getByText('Không có đơn thuốc đang dùng.', { exact: true }).count() === 0,
      'A list failure is not presented as a patient with no current prescriptions');
    listStatus = 200;
    await page.getByRole('button', { name: 'Thử lại danh sách', exact: true }).click();
    await page.locator('.dr-rx-card').waitFor();
    check(true, 'List retry recovers without resetting successful statistics');
    recordStatus = 404;
    await openTab();
    check(await page.locator('.dr-rx-card a').first().getAttribute('href') === '/doctor/appointments/11',
      'A missing medical record does not block prescriptions or their real appointment IDs');
    check((await page.locator('.dr-rx-card a').first().innerText()).includes('#11'),
      'Missing appointment metadata is shown as its ID, not an invented date');
    recordStatus = 500;
    await openTab();
    await page.getByRole('button', { name: 'Thử lại ngày buổi khám', exact: true }).waitFor();
    recordStatus = 200;
    await page.getByRole('button', { name: 'Thử lại ngày buổi khám', exact: true }).click();
    await page.getByRole('link', { name: 'Buổi khám 10/12/2026 ↗', exact: true }).waitFor();
    check(true, 'Failed appointment metadata is independently retryable');
    prescriptions[0].items.find(row => row.current).medicineId = null;
    await openTab();
    await page.getByRole('button', { name: 'Sửa đơn', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.locator('.dr-rx-item-toggle').first().click();
    await modal.getByText(/Thuốc cũ: Amlodipine/).waitFor();
    check((await modal.getByLabel('Tên thuốc', { exact: true }).first().innerText()).includes('Chọn thuốc từ danh mục'),
      'Legacy medicine identity is not guessed from its matching name');
    await modal.getByLabel('Tên thuốc', { exact: true }).first().click();
    const picker = modal.getByRole('listbox');
    check(await picker.evaluate(el => el.scrollHeight > el.clientHeight && el.clientHeight <= 264
      && getComputedStyle(el).overflowY === 'auto'),
    'A long medicine catalog is bounded to about six visible rows and scrolls internally');
    await page.keyboard.press('End');
    check(await picker.evaluate(el => el.scrollTop > 0),
      'Keyboard navigation scrolls the active medicine into view inside the bounded list');
    await page.keyboard.press('Escape');
    check(await modal.isVisible() && await modal.getByRole('listbox').count() === 0,
      'Escape closes only the medicine picker, not the prescription edit dialog');
    await modal.getByLabel('Tên thuốc', { exact: true }).first().click();
    await page.setViewportSize({ width: 1000, height: 900 });
    await modal.getByRole('listbox').waitFor({ state: 'hidden' });
    check(await modal.isVisible(), 'Resizing closes the picker safely instead of leaving a clipped popup');
    await modal.getByLabel('Tên thuốc', { exact: true }).first().click();
    await modal.locator('.dr-rx-edit-scroll').evaluate(el => el.scrollTop += 20);
    await modal.getByRole('listbox').waitFor({ state: 'hidden' });
    check(await modal.isVisible(), 'Scrolling the surrounding dialog closes its anchored picker');
    await page.setViewportSize({ width: 1440, height: 1100 });
    await modal.getByLabel('Tên thuốc', { exact: true }).first().click();
    await modal.getByRole('option', { name: 'Amlodipine 5mg', exact: true }).click();
    check(await modal.getByLabel('Đơn vị', { exact: true }).first().inputValue() === 'mg',
      'Explicit legacy catalog reconciliation still preserves the clinical dose unit');
    await modal.getByRole('button', { name: 'Thêm thuốc', exact: true }).click();
    check(await modal.locator('.dr-rx-editor').count() === 3,
      'The edit dialog can add a medicine without creating a new prescription');
    check(await modal.locator('.dr-rx-item-toggle').nth(2).getAttribute('aria-expanded') === 'true',
      'A newly added medicine expands automatically for entry');
    await modal.locator('.dr-rx-item-toggle').nth(2).click();
    const writesBeforeInvalid = requests.filter(request => request.method === 'PUT').length;
    await modal.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    check(await modal.locator('.dr-rx-item-toggle').nth(2).getAttribute('aria-expanded') === 'true'
      && requests.filter(request => request.method === 'PUT').length === writesBeforeInvalid,
    'Saving an incomplete collapsed medicine expands its errors without writing');
    const newEditor = modal.locator('.dr-rx-editor').nth(2);
    await page.setViewportSize({ width: 360, height: 900 });
    await newEditor.getByLabel('Tên thuốc', { exact: true }).evaluate(el => el.scrollIntoView({ block: 'end' }));
    await newEditor.getByLabel('Tên thuốc', { exact: true }).click();
    check(await modal.getByRole('listbox').evaluate(el => {
      const list = el.getBoundingClientRect();
      const bounds = el.closest('dialog').getBoundingClientRect();
      return list.top >= Math.max(0, bounds.top) && list.bottom <= Math.min(innerHeight, bounds.bottom);
    }), 'The medicine popup stays inside the small-screen dialog even beside its bottom edge');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    check((await newEditor.getByLabel('Tên thuốc', { exact: true }).innerText()).includes('Catalog medicine 39')
      && await newEditor.getByLabel('Đơn vị', { exact: true }).inputValue() === 'Viên',
    'A new medicine can be chosen by keyboard and receives its catalog default unit');
    await newEditor.getByLabel('Liều mỗi lần', { exact: true }).fill('1');
    await newEditor.getByLabel('Số ngày dùng', { exact: true }).fill('40');
    await newEditor.getByLabel('Giờ uống (HH:mm, cách nhau bằng dấu phẩy)', { exact: true }).fill('08:00,08:00');
    await newEditor.getByLabel('Hướng dẫn dùng thuốc', { exact: true }).fill('Uống sau bữa ăn');
    await modal.locator('.dr-rx-item-toggle').nth(2).click();
    await modal.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    check(await modal.locator('.dr-rx-item-toggle').nth(2).getAttribute('aria-expanded') === 'true'
      && requests.filter(request => request.method === 'PUT').length === writesBeforeInvalid,
    'Custom schedule validation opens its exact collapsed medicine and never submits duplicate times');
    await page.waitForFunction(() => document.activeElement?.dataset.field === 'scheduleTimes');
    check(await newEditor.getByLabel('Giờ uống (HH:mm, cách nhau bằng dấu phẩy)', { exact: true })
      .evaluate(el => el === document.activeElement),
    'Custom schedule errors focus the actual time field, never the medicine dosage');
    await modal.getByRole('button', { name: 'Bỏ thuốc 3', exact: true }).click();
    check(await modal.locator('.dr-rx-editor').count() === 2,
      'Removing a draft medicine is local until the prescription is saved');
    check(await modal.getByLabel('Ngày kết thúc (tự tính)', { exact: true }).inputValue() === '2026-12-18',
      'Removing the longest draft medicine recalculates the prescription end date');
    await modal.getByRole('button', { name: 'Hủy', exact: true }).click();
    await modal.getByRole('button', { name: 'Bỏ thay đổi và đóng', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 1440, height: 1100 });
    prescriptions[0].startDate = '2026-12-15';
    prescriptions[0].startDateEditable = true;
    await openTab();
    await page.getByRole('button', { name: 'Sửa đơn', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.getByLabel('Ngày bắt đầu', { exact: true }).waitFor();
    check(await modal.getByLabel('Ngày bắt đầu', { exact: true }).isEditable(),
      'The server eligibility flag unlocks a not-yet-started course date');
    await modal.getByLabel('Ngày bắt đầu', { exact: true }).fill('2026-12-16');
    check(await modal.getByLabel('Ngày kết thúc (tự tính)', { exact: true }).inputValue() === '2026-12-22',
      'Changing an eligible start date immediately recalculates the inclusive end date');
    await modal.getByRole('button', { name: 'Hủy', exact: true }).click();
    await modal.getByRole('button', { name: 'Bỏ thay đổi và đóng', exact: true }).click();
    prescriptions[0].startDateEditable = false;
    await openTab();
    await page.getByRole('button', { name: 'Sửa đơn', exact: true }).click();
    modal = page.getByRole('dialog');
    await modal.getByLabel('Ngày bắt đầu', { exact: true }).waitFor();
    check(!(await modal.getByLabel('Ngày bắt đầu', { exact: true }).isEditable()),
      'A future-looking date is still locked when the server reports historical doses');
    await page.keyboard.press('Escape');
    const original = prescriptions;
    prescriptions = [];
    await page.goto('http://127.0.0.1:5181/doctor/patients/1', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đơn thuốc', exact: true }).click();
    await page.getByText('Không có đơn thuốc đang dùng.', { exact: true }).waitFor();
    check(await page.getByText('Chưa có lịch sử đơn thuốc.', { exact: true }).count() === 1
      && await page.getByRole('button', { name: /Tạo đơn|Đơn mới/ }).count() === 0,
    'An empty patient has truthful independent empty states, not a replacement create form');
    prescriptions = original;
    await openTab();
    deferDetail = true;
    const oldDetailStarted = page.waitForRequest(request => new URL(request.url()).pathname === '/api/v1/prescriptions/24');
    await page.locator('.dr-rx-history tbody tr').filter({ hasText: '#24' })
      .getByRole('button', { name: 'Xem chi tiết →', exact: true }).click();
    await oldDetailStarted;
    await page.evaluate(() => {
      history.pushState({}, '', '/doctor/patients/2');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByText('Không có đơn thuốc đang dùng.', { exact: true }).waitFor();
    const oldDetailReturned = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/prescriptions/24');
    deferDetail = false;
    heldDetail();
    await oldDetailReturned;
    check(await page.getByRole('dialog').count() === 0
      && await page.getByText('Historical current name', { exact: true }).count() === 0,
    'A late previous-patient detail cannot reopen a dialog or replace the new patient state');
    check(!requests.some(request => request.method === 'POST' && request.path === '/api/v1/prescriptions'),
      'The tab never creates a new prescription');
    check(errors.length === 0, 'No browser runtime errors');
    return { count: checks.length, checks, errors };
  } catch (error) {
    return { failure: error.message, checks, errors, url: page.url(),
      dialogText: await page.locator('dialog').allTextContents(),
      labels: await page.locator('dialog label').allTextContents(),
      widths: await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth,
        sidebar: getComputedStyle(document.querySelector('.layout-sidebar')).display,
        rx: document.querySelector('.dr-rx-page').getBoundingClientRect().toJSON() })) };
  } finally {
    if (heldWrite) heldWrite();
    if (heldAdherence) heldAdherence();
    if (heldDetail) heldDetail();
    await context.close();
  }
}
