/* eslint-disable no-unused-expressions -- Executed by the Playwright browser harness. */
async (browserPage) => {
  const context = await browserPage.context().browser().newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage(); page.setDefaultTimeout(6000);
  const checks = [], errors = [];
  const check = (condition, label) => { if (!condition) throw Error(label); checks.push(label); };
  page.on('pageerror', error => errors.push(error.message));
  let release, staleRequested = false, completion;
  const detail = { appointmentId: 11, start: '2026-12-14T08:00:00', end: '2026-12-14T08:30:00', status: 'Booked',
    checkInTime: '2026-12-14T07:55:00', examStartedAt: '2026-12-14T08:00:00', queueNumber: 1,
    patientId: 1, patientCode: 'TEST-P001', patientName: 'Exam patient', patientPhone: '0900009001', doctorName: 'Test Doctor',
    ownVisit: true, medicines: [], gender: 'Male', dateOfBirth: '1950-01-01' };
  const option = (id, name) => ({ medicineId: id, displayName: name, innName: name, viName: 'Catalog description', route: 'Uống', defaultUnit: 'Viên', strength: '5mg' });
  await context.addInitScript(() => localStorage.setItem('ecare.token', 'test'));
  await context.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    let payload = null;
    if (path === '/api/v1/auth/me') payload = { userId: 4, fullName: 'Test Doctor', role: 'DOCTOR' };
    else if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 };
    else if (path === '/api/v1/doctor/appointments/11') payload = detail;
    else if (path.endsWith('/prescribing-context')) payload = { responsibleDoctor: true, allergies: null, currentMedicines: [] };
    else if (path.endsWith('/medical-record')) payload = { patientId: 1, appointments: [], chronicConditions: [] };
    else if (path === '/api/v1/medicines') {
      if (url.searchParams.get('q') === 'Old') { staleRequested = true; await new Promise(resolve => { release = resolve; }); payload = [option(1, 'Old result')]; }
      else payload = [option(2, 'New medicine 5mg')];
    } else if (path.endsWith('/exam')) { completion = request.postDataJSON(); payload = { ...detail, ...completion, status: 'Completed' }; }
    await route.fulfill({ json: { success: true, payload } });
  });
  try {
    await page.goto('http://127.0.0.1:5177/doctor/appointments/11');
    await page.getByRole('button', { name: '+ Thêm thuốc', exact: true }).click();
    const input = page.locator('.rx [role=combobox]');
    await input.fill('Old');
    await page.waitForTimeout(400);
    check(staleRequested, 'Catalog search is debounced');
    await input.fill('New');
    await page.getByRole('option', { name: /New medicine/ }).waitFor();
    check(await page.getByRole('listbox').getByRole('option').locator('span').innerText() === 'Catalog description · Uống', 'Examination keeps its full suggestion presentation');
    release(); await page.waitForTimeout(100);
    check(await page.getByRole('option', { name: /Old result/ }).count() === 0, 'Late catalog responses do not replace current suggestions');
    await page.getByRole('option', { name: /New medicine/ }).click();
    check(await input.inputValue() === 'New medicine 5mg', 'Mouse selection updates examination draft');
    await input.fill('New'); await page.getByRole('listbox').getByRole('option').waitFor(); await input.press('Escape');
    check(await page.getByRole('listbox').getByRole('option').count() === 0, 'Escape dismisses suggestions');
    await input.press('ArrowDown'); await page.getByRole('listbox').getByRole('option').waitFor(); await input.press('Enter');
    check(await input.inputValue() === 'New medicine 5mg', 'Keyboard selection remains available in examination');
    await page.getByLabel('Chẩn đoán', { exact: false }).fill('Exam diagnosis');
    await page.getByLabel('Kết luận và hướng điều trị', { exact: false }).fill('Exam plan');
    await page.getByRole('radio', { name: /Không/ }).check();
    await page.locator('.rx-row').getByLabel('Liều', { exact: false }).fill('1');
    await page.locator('.rx-row').getByLabel('Cách dùng', { exact: false }).fill('Sau ăn');
    page.once('dialog', dialog => dialog.accept());
    const completed = page.waitForResponse(response => response.url().endsWith('/exam'));
    await page.getByRole('button', { name: 'Hoàn tất khám', exact: true }).click();
    await completed;
    check(completion?.complete === true && completion.medicines[0].medicineId === 2, 'Examination completion still sends selected catalog medicine');
    check(errors.length === 0, 'No examination runtime errors');
    return { count: checks.length, checks };
  } catch (error) { return { failure: error.message, checks, errors, text: await page.locator('main').innerText() }; }
  finally { await context.close(); }
}
