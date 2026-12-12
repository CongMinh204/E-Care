/* eslint-disable no-unused-expressions -- Executed by the browser harness. */
async browserPage => {
  // Use a disposable tab on the application's login page. All application APIs are intercepted.
  await browserPage.evaluate(() => {
    const item = (itemId, medicineId, medicineName, extra = {}) => ({
      itemId, medicineId, medicineName, current: true, dosage: '1', unit: 'Viên',
      frequencyPerDay: 1, scheduleTimes: '07:00', durationDays: 30, instructions: 'Uống sau ăn.', ...extra,
    });
    const prescription = { prescriptionId: 9, patientId: 7, doctorId: 4, doctorName: 'Test Doctor',
      appointmentId: 9, diagnosis: 'Test diagnosis', startDate: '2026-12-12', endDate: '2027-01-10',
      startDateEditable: false, notes: 'Test notes', status: 'Active',
      items: [item(91, 1, 'Amlodipine (Amlor) 5mg'), item(92, 2, 'Atorvastatin (Lipitor) 10mg', { scheduleTimes: '19:30' })] };
    const medicines = [[1, 'Amlodipine (Amlor) 5mg'], [2, 'Atorvastatin (Lipitor) 10mg'],
      [3, 'Metformin prolonged release tablet with a long catalog name and strength 500mg '.repeat(2).trim()]]
      .map(([medicineId, displayName]) => ({ medicineId, displayName, innName: displayName,
        strength: '5mg', brandName: null, viName: null, defaultUnit: 'Viên', route: 'Uống' }));
    const state = { requests: [], writes: [], unexpected: [], errors: [], writeStatus: 200, deferWrite: false,
      release: null, fieldErrors: null, prescription, medicines };
    window.__rxTableTest = state;
    window.addEventListener('error', event => state.errors.push(event.message));
    window.fetch = async (input, options = {}) => {
      const url = new URL(String(input), location.origin);
      const path = url.pathname;
      const method = options.method || 'GET';
      state.requests.push({ path, method });
      const user = { userId: 4, fullName: 'Test Doctor', role: 'DOCTOR', phone: '0900000000', email: null };
      let status = 200;
      let payload;
      if (path === '/api/v1/auth/login' && method === 'POST') payload = { token: 'fake-table-test-token', user };
      else if (method === 'PUT' && path === '/api/v1/prescriptions/9') {
        const body = JSON.parse(options.body);
        state.writes.push(body);
        if (state.deferWrite) await new Promise(resolve => { state.release = resolve; });
        status = state.writeStatus;
        if (status === 200) Object.assign(prescription, body, { items: body.items.map((row, i) => ({ ...row, itemId: 100 + i, current: true })) });
        payload = prescription;
      } else if (method !== 'GET') { state.unexpected.push(`${method} ${path}`); status = 500; }
      else if (path === '/api/v1/auth/me') payload = user;
      else if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 };
      else if (path === '/api/v1/doctor/patients') payload = [];
      else if (path === '/api/v1/patients/7') payload = { patientId: 7, userId: 17, patientCode: 'TEST-P007',
        fullName: 'Test Patient', phone: '0900009007', dateOfBirth: '1954-12-12', gender: 'Male',
        email: null, address: null, emergencyContact: null, healthBackground: null,
        responsibleDoctorId: 4, responsibleDoctorName: 'Test Doctor', status: 'Active' };
      else if (path === '/api/v1/patients/7/prescriptions') payload = [prescription];
      else if (path === '/api/v1/prescriptions/9') payload = prescription;
      else if (path === '/api/v1/medicines') payload = medicines;
      else if (path === '/api/v1/patients/7/medication-adherence') payload = {
        patientId: 7, from: '2026-11-13T00:00:00', to: '2026-12-12T23:59:59',
        totalDoses: 0, takenDoses: 0, missedDoses: 0, pendingDoses: 0, adherenceRate: 0 };
      else if (path === '/api/v1/patients/7/vitals/latest') payload = null;
      else if (path === '/api/v1/doctor/appointments') payload = { items: [] };
      else if (path === '/api/v1/patients/7/medical-record') payload = { medicalRecordId: 7, patientId: 7,
        allergies: null, pastDiagnoses: null, chronicConditions: [], appointments: [] };
      else { status = 500; state.unexpected.push(path); }
      return Response.json(status === 200 ? { success: true, message: 'Request successful', payload }
        : { success: false, code: 'VALIDATION_ERROR', fieldErrors: state.fieldErrors, message: 'Test validation failure' }, { status });
    };
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const input of document.querySelectorAll('input')) {
      if (input.type === 'checkbox') continue;
      setValue.call(input, input.type === 'password' ? 'fake-test-password' : '0900000000');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await browserPage.evaluate(() => document.querySelector('form').requestSubmit());
  return await browserPage.evaluate(async () => {
    const state = window.__rxTableTest;
    const checks = [];
    const wait = async predicate => {
      const deadline = performance.now() + 5000;
      while (!predicate()) {
        if (performance.now() > deadline) throw new Error('Timed out: ' + document.body.innerText.slice(-1000));
        await new Promise(resolve => setTimeout(resolve, 15));
      }
    };
    const check = (result, label) => { if (!result) throw new Error(label); checks.push(label); };
    const click = (text, root = document) => {
      const button = [...root.querySelectorAll('button')].find(node => node.textContent.trim().replace(/^[＋+]\s*/, '') === text);
      if (!button) throw new Error(`Missing button: ${text}`);
      button.click();
    };
    const fill = (element, value) => {
      if (!element || element.closest('[hidden]')) throw new Error('Attempted to edit a collapsed field');
      const prototype = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await wait(() => location.pathname === '/doctor/patients');
    history.pushState({}, '', '/doctor/patients/7'); dispatchEvent(new PopStateEvent('popstate'));
    await wait(() => document.querySelector('.dr-tabs'));
    click('Đơn thuốc'); await wait(() => document.querySelector('.dr-rx-card'));
    click('Sửa đơn'); await wait(() => document.querySelector('dialog .dr-rx-editor'));
    const modal = document.querySelector('dialog');
    check(modal.querySelector('.dr-rx-edit-table')?.tagName === 'TABLE', 'medicines use a semantic table in the actual dialog');
    const editors = () => [...modal.querySelectorAll('.dr-rx-editor')];
    const toggles = () => [...modal.querySelectorAll('.dr-rx-item-toggle')];
    const expanded = () => toggles().filter(button => button.getAttribute('aria-expanded') === 'true');
    const field = (index, name) => editors()[index].querySelector(`[data-field="${name}"]`);
    check(editors().length === 2 && expanded().length === 0, 'existing medicines start collapsed');
    toggles()[0].click(); await wait(() => expanded().length === 1);
    check(!field(0, 'medicineName') && field(0, 'unit').readOnly, 'catalog identity is displayed once in its read-only row and the original unit stays read-only');
    fill(field(0, 'dosage'), '1/2'); await new Promise(resolve => setTimeout(resolve, 15));
    toggles()[1].click(); await wait(() => toggles()[1].getAttribute('aria-expanded') === 'true');
    check(expanded().length === 1, 'opening another medicine closes the previous editor');
    toggles()[0].click(); await wait(() => toggles()[0].getAttribute('aria-expanded') === 'true');
    check(field(0, 'dosage').value === '1/2', 'switching rows preserves edited values');
    const collapse = editors()[0].querySelector('.dr-rx-item-foot button:last-child');
    collapse.focus(); collapse.click(); await wait(() => expanded().length === 0);
    check(document.activeElement === toggles()[0], 'collapsing returns keyboard focus to the row opener');

    click('Thêm thuốc', modal); await wait(() => editors().length === 3);
    check(expanded().length === 1 && toggles()[2].getAttribute('aria-expanded') === 'true', 'adding a medicine opens only the new row');
    toggles()[2].click(); await wait(() => expanded().length === 0);
    modal.querySelector('form').requestSubmit();
    await wait(() => toggles()[2].getAttribute('aria-expanded') === 'true');
    check(state.writes.length === 0, 'a collapsed incomplete medicine opens for validation without a write');
    field(2, 'medicineId').click(); await wait(() => modal.querySelector('[role="listbox"]'));
    const list = modal.querySelector('[role="listbox"]').getBoundingClientRect();
    const scroll = modal.querySelector('.dr-rx-edit-scroll').getBoundingClientRect();
    check(list.top >= scroll.top - 1 && list.bottom <= scroll.bottom + 1, 'catalog popup fits the actual scrolling body');
    [...modal.querySelectorAll('[role="option"]')].find(option => option.textContent.startsWith('Metformin')).click();
    await wait(() => field(2, 'medicineId').querySelector('span').textContent.startsWith('Metformin'));
    const selectedName = field(2, 'medicineId').querySelector('span');
    const pickerRect = field(2, 'medicineId').getBoundingClientRect();
    const nameRect = selectedName.getBoundingClientRect();
    check(nameRect.top >= pickerRect.top && nameRect.bottom <= pickerRect.bottom, 'long selected medicine names stay inside their picker');
    fill(field(2, 'dosage'), '1'); fill(field(2, 'scheduleTimes'), '08:00,08:00');
    fill(field(2, 'instructions'), 'After a meal'); await new Promise(resolve => setTimeout(resolve, 15));
    toggles()[2].click(); await wait(() => expanded().length === 0);
    modal.querySelector('form').requestSubmit();
    await wait(() => document.activeElement === field(2, 'scheduleTimes'));
    check(expanded().length === 1 && state.writes.length === 0, 'invalid custom times open and focus exactly one editor');
    click('Bỏ thuốc 3', modal); await wait(() => editors().length === 2);
    check(expanded().length === 0 && field(0, 'dosage').value === '1/2', 'removing the active draft preserves the other edited medicine');

    state.writeStatus = 400;
    state.fieldErrors = { 'items[1].dosage': 'Test invalid dose', 'items[0].instructions': 'Test instructions' };
    modal.querySelector('form').requestSubmit();
    await wait(() => state.writes.length === 1 && document.activeElement === field(1, 'dosage'));
    check(expanded().length === 1 && toggles()[1].getAttribute('aria-expanded') === 'true', 'server field errors open and focus the first affected medicine');
    check(field(0, 'dosage').value === '1/2', 'server rejection preserves drafts');
    check(getComputedStyle(modal.querySelector('#rx-edit-note')).resize === 'none', 'prescription notes keep a fixed height');
    check(!modal.textContent.includes('Chỉ cập nhật các cữ chờ uống'), 'removed helper copy remains absent');

    const scrollingBody = modal.querySelector('.dr-rx-edit-scroll');
    const footer = modal.querySelector('.dr-rx-dialog-actions');
    const before = footer.getBoundingClientRect().top;
    scrollingBody.scrollTop = scrollingBody.scrollHeight;
    await new Promise(resolve => requestAnimationFrame(resolve));
    check(Math.abs(before - footer.getBoundingClientRect().top) < 1, 'footer actions stay fixed while the form body scrolls');
    check(modal.scrollWidth <= modal.clientWidth + 1, 'popup has no horizontal overflow');

    state.writeStatus = 200; state.fieldErrors = null; state.deferWrite = true;
    modal.querySelector('form').requestSubmit(); await wait(() => typeof state.release === 'function');
    check(toggles().every(button => button.matches(':disabled')), 'medicine controls are disabled during a write');
    click('Hủy', modal); check(modal.open, 'an in-flight save cannot close the dialog');
    state.release(); await wait(() => !document.querySelector('.dr-rx-edit-dialog'));
    const body = state.writes.at(-1);
    check(body.items.length === 2 && body.items[0].dosage === '1/2'
      && body.items[0].itemId === 91 && body.items[0].medicineId === 1
      && body.items[0].medicineName === 'Amlodipine (Amlor) 5mg' && body.items[0].unit === 'Viên',
    'saving preserves medicine identity, original unit, item identity and the retained dose edit');
    check(state.unexpected.length === 0 && state.errors.length === 0, 'no unexpected requests or browser runtime errors');
    return { checks, requests: state.requests.length };
  });
}
