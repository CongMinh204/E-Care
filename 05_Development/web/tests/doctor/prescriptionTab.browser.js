/* eslint-disable no-unused-expressions -- Executed by the Playwright browser harness. */
async (browserPage) => {
  const context = await browserPage.context().browser().newContext({ viewport: { width: 1440, height: 1100 }, timezoneId: 'America/New_York' });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const checks = [], errors = [], writes = [];
  const check = (condition, name) => { if (!condition) throw Error(name); checks.push(name); };
  page.on('pageerror', error => errors.push(error.message));
  const medicine = (id, name) => ({ medicineId: id, displayName: name, innName: name, defaultUnit: 'Viên', route: 'Uống', strength: '5mg' });
  const catalog = [medicine(1, 'Amlodipine 5mg'), medicine(2, 'Losartan 50mg')];
  const line = { itemId: 1, medicineId: 1, current: true, medicineName: 'Amlodipine 5mg', dosage: '1', unit: 'Viên', frequencyPerDay: 1, scheduleTimes: '08:00', durationDays: 7, instructions: 'Sau ăn' };
  let prescriptions = [{ prescriptionId: 28, patientId: 1, doctorId: 4, doctorName: 'Test Doctor', appointmentId: 11,
    diagnosis: 'Old diagnosis', startDate: '2026-12-01', status: 'Active', items: [line] },
    { prescriptionId: 24, patientId: 1, doctorId: 4, status: 'Cancelled', startDate: '2026-11-01', items: [line], notes: 'Saved historical note' }];
  let profileStatus = 200;
  let failCreate = false, failList = false, failCatalog = false, failStop = false;
  let releaseCreate, holdCreate = false;
  await context.addInitScript(() => localStorage.setItem('ecare.token', 'fake-test-token'));
  await context.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    let status = 200, payload = {};
    if (path === '/api/v1/auth/me') payload = { userId: 4, fullName: 'Test Doctor', role: 'DOCTOR' };
    else if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 };
    else if (/^\/api\/v1\/patients\/\d+$/.test(path)) {
      status = profileStatus;
      const id = Number(path.split('/').pop());
      payload = { patientId: id, userId: 8, patientCode: `TEST-P00${id}`, fullName: `Test patient ${id}`, dateOfBirth: '1950-01-01', gender: 'Male', status: 'Active', responsibleDoctorId: 4 };
    } else if (path.endsWith('/medical-record')) payload = { patientId: 1, appointments: [] };
    else if (path.endsWith('/medication-adherence')) payload = { patientId: 1, from: '2026-12-01', to: '2026-12-31', totalDoses: 10, takenDoses: 6, missedDoses: 2, pendingDoses: 2, adherenceRate: 75 };
    else if (path.endsWith('/prescriptions') && path.includes('/patients/')) { payload = path.includes('/2/') ? [] : prescriptions; if (failList) status = 500; }
    else if (path === '/api/v1/medicines') {
      if (failCatalog) status = 500;
      const q = (url.searchParams.get('q') || '').toLowerCase(); payload = catalog.filter(row => row.displayName.toLowerCase().includes(q));
    } else if (path === '/api/v1/prescriptions' && request.method() === 'POST') {
      const body = request.postDataJSON(); writes.push(body);
      if (holdCreate) await new Promise(resolve => { releaseCreate = resolve; });
      if (failCreate) status = 409;
      else { status = 201; payload = { ...body, prescriptionId: 55, doctorId: 4, status: 'Active', items: body.items.map((row, index) => ({ ...row, itemId: 900 + index })) }; prescriptions = [payload, ...prescriptions]; }
    } else if (path.endsWith('/stop')) {
      if (failStop) status = 500;
      else { const id = Number(path.split('/')[4]); prescriptions = prescriptions.map(row => row.prescriptionId === id ? { ...row, status: 'Cancelled' } : row); payload = prescriptions.find(row => row.prescriptionId === id); }
    } else if (/\/prescriptions\/\d+$/.test(path)) payload = prescriptions.find(row => row.prescriptionId === Number(path.split('/').pop()));
    else payload = null;
    await route.fulfill({ status, json: status < 300 ? { success: true, payload } : { success: false, code: status === 409 ? 'MEDICINE_ALREADY_PRESCRIBED' : 'INTERNAL_ERROR', message: 'Test failure' } });
  });
  const action = name => page.getByRole('button', { name, exact: true });
  const form = page.locator('.dr-rx-create');
  const row = n => form.getByRole('region', { name: `Thuốc ${n}`, exact: true });
  async function choose(section, query) {
    await section.getByRole('combobox').fill(query);
    await page.getByRole('option', { name: new RegExp(query) }).first().waitFor();
    await section.getByRole('combobox').press('ArrowDown');
    await section.getByRole('combobox').press('Enter');
  }
  async function fillDraft() {
    await form.getByLabel('Chẩn đoán', { exact: true }).fill('New diagnosis');
    await choose(row(1), 'Losartan');
    await row(1).getByLabel('Liều mỗi lần').fill('1');
    await row(1).getByLabel('Hướng dẫn dùng thuốc').fill('Sau ăn');
  }
  try {
    await page.goto('http://127.0.0.1:5177/doctor/patients/1', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đơn thuốc', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.dr-rx-create [aria-label="Chẩn đoán"]')?.matches(':enabled'));
    check(await form.locator('input[type=date]').count() === 0, 'Start date is automatic');
    check(await action('Sửa đơn').count() === 0, 'Issued prescriptions have no edit action');
    check(!(await page.locator('.dr-rx-history').getAttribute('open')), 'History starts collapsed');
    check(await form.getByRole('combobox').inputValue() === '', 'Production starts with an empty medicine');
    check(await page.getByText('75%', { exact: true }).isVisible(), 'Patient-wide adherence is available');
    await fillDraft();
    check(await row(1).getByLabel('Đơn vị', { exact: true }).inputValue() === 'Viên', 'Catalog supplies the default unit');
    await row(1).getByRole('button', { name: 'Thu gọn', exact: true }).click();
    await row(1).getByRole('button', { expanded: false }).click();
    check(await row(1).getByLabel('Hướng dẫn dùng thuốc').inputValue() === 'Sau ăn', 'Collapse preserves all draft fields');
    await action('+ Thêm thuốc').click();
    await row(2).getByRole('button', { name: 'Thu gọn', exact: true }).click();
    await form.getByRole('button', { name: 'Kê đơn mới', exact: true }).click();
    await row(2).getByRole('combobox').waitFor();
    check(await row(2).getByRole('button', { expanded: true }).isVisible(), 'Invalid hidden medicine is opened');
    await row(2).getByRole('button', { name: 'Bỏ thuốc 2' }).click();
    failStop = true;
    await action('Dừng đơn').click(); await action('Xác nhận dừng đơn').click();
    await page.locator('dialog [role=alert]').waitFor();
    await action('Quay lại').click();
    check(await action('Dừng đơn').isVisible(), 'Failed stop leaves course active');
    failStop = false;
    await action('Dừng đơn').click(); await action('Xác nhận dừng đơn').click();
    await page.getByText('Đã dừng đơn thuốc và hủy các cữ chờ uống trong tương lai.').waitFor();
    check(await form.getByLabel('Chẩn đoán', { exact: true }).inputValue() === 'New diagnosis', 'Stopping preserves the draft');
    check(await page.locator('.dr-rx-history').getAttribute('open') !== null, 'Stop opens history');
    failCreate = true;
    await form.getByRole('button', { name: 'Kê đơn mới', exact: true }).click();
    await form.getByRole('alert').waitFor();
    check(prescriptions[0].status === 'Cancelled', 'Failed creation never reactivates stopped course');
    check(await form.getByLabel('Chẩn đoán', { exact: true }).inputValue() === 'New diagnosis', 'Create failure preserves diagnosis');
    await action('7 ngày').click();
    failCreate = false; failList = true;
    await form.getByRole('button', { name: 'Kê đơn mới', exact: true }).click();
    await page.getByText('Đã kê đơn mới.').waitFor();
    await action('Thử lại danh sách').waitFor();
    check(await form.getByLabel('Chẩn đoán', { exact: true }).inputValue() === '', 'Only acknowledged create clears the draft');
    const clinicToday = await page.evaluate(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
    check(writes[1].startDate === clinicToday, 'New course starts on the clinic day at submission');
    check(writes.length === 2 && !('appointmentId' in writes[1]) && !('itemId' in writes[1].items[0]), 'Create payload contains no old appointment or item identity');
    check(await action('7 ngày').getAttribute('aria-pressed') === 'true', 'Mutation refresh preserves adherence period');
    failList = false; await action('Thử lại danh sách').click();
    await page.getByRole('heading', { name: 'Đơn #55' }).waitFor();
    check(await page.locator('a[href$="/null"], a[href$="/undefined"]').count() === 0, 'Standalone prescriptions have no invalid appointment link');
    await page.locator('.dr-rx-history').getByRole('row').filter({ hasText: '#24' }).getByRole('button', { name: 'Xem chi tiết →' }).click();
    await page.getByRole('dialog').getByText('Saved historical note', { exact: false }).waitFor();
    await action('Đóng chi tiết đơn').click();
    failCatalog = true; await row(1).getByRole('combobox').fill('Amlodipine');
    await row(1).getByText(/Không tải được danh mục/).waitFor();
    failCatalog = false; await row(1).getByRole('combobox').fill('Absent');
    await row(1).getByText('Không có thuốc này trong danh mục.').waitFor();
    await fillDraft();
    holdCreate = true; await form.getByRole('button', { name: 'Kê đơn mới', exact: true }).click();
    await form.getByRole('button', { name: 'Đang lưu…' }).waitFor();
    await page.waitForTimeout(100);
    await page.goto('http://127.0.0.1:5177/doctor/patients/2');
    await page.getByRole('button', { name: 'Đơn thuốc', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.dr-rx-create [aria-label="Chẩn đoán"]')?.matches(':enabled'));
    releaseCreate();
    check(await form.getByLabel('Chẩn đoán', { exact: true }).inputValue() === '', 'Another patient receives a clean draft');
    check(await page.getByText('Đã kê đơn mới.', { exact: true }).count() === 0, 'Late creation cannot notify another patient');
    await page.setViewportSize({ width: 390, height: 900 });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Narrow layout does not overflow the page');
    profileStatus = 403;
    await page.reload();
    await page.getByRole('button', { name: 'Thử lại thông tin bệnh nhân' }).waitFor();
    check(await form.getByRole('button', { name: 'Kê đơn mới', exact: true }).isDisabled(), 'Missing identity blocks prescribing');
    profileStatus = 200;
    await page.getByRole('button', { name: 'Thử lại thông tin bệnh nhân' }).click();
    await page.waitForFunction(() => document.querySelector('.dr-rx-create [aria-label="Chẩn đoán"]')?.matches(':enabled'));
    check(await form.getByRole('button', { name: 'Kê đơn mới', exact: true }).isEnabled(), 'Identity failure has an explicit read retry');
    check(errors.length === 0, 'No browser runtime errors');
    return { count: checks.length, checks };
  } catch (error) { return { failure: error.message, checks, errors, text: await page.locator('main').innerText(), labels: await form.locator('label').evaluateAll(rows => rows.map(el => el.outerHTML)), dialog: await page.locator('dialog').count() }; }
  finally { await context.close(); }
}
