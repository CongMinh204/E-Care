/* eslint-disable no-unused-expressions -- Executed by the intercepted browser harness. */
async () => {
  const { default: React } = await import('/node_modules/.vite/deps/react.js');
  const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
  const { default: MedicalRecordTab } = await import('/src/doctor/MedicalRecordTab.tsx');
  const originalFetch = window.fetch, originalOpen = window.open;
  const originalRoot = document.getElementById('root');
  if (originalRoot) originalRoot.style.display = 'none';
  const container = document.createElement('div'); container.className = 'dr-page';
  container.style.padding = '16px'; document.body.append(container);
  const root = ReactDOM.createRoot(container), checks = [], requests = [];
  const wait = async predicate => {
    for (let i = 0; i < 150; i++) { if (predicate()) return; await new Promise(r => setTimeout(r, 30)); }
    throw new Error('Timed out: ' + predicate.toString());
  };
  const check = (value, label) => { if (!value) throw new Error(label); checks.push(label); };
  const profile = { patientId: 7, userId: 10, patientCode: 'TEST-RECORD-7', fullName: 'Nguyễn Văn An', phone: '0900000101',
    cccd: '012345678901', dateOfBirth: '1952-03-12', gender: 'Male', address: 'Địa chỉ tự do',
    responsibleDoctorName: 'Responsible Doctor', emergencyContact: 'Nguyễn Thị Hà. Điện thoại: 0900000102', healthBackground: 'Saved patient background' };
  const visit = { appointmentId: 42, doctorId: 2, doctorName: 'Examining Doctor', specialty: 'Tim mạch', scheduledStart: '2026-12-14T09:30:00',
    checkInTime: '2026-12-14T09:15:00', reason: 'Saved visit reason', symptoms: 'Saved disease course', findings: 'Saved clinical findings',
    diagnosis: 'Saved diagnosis', conclusion: 'Saved conclusion', advice: 'Saved patient advice', suggestedReexamDate: '2026-12-28',
    vitals: { systolicBp: 125, diastolicBp: 80, temperature: 36.5, measuredAt: '2026-12-14T09:25:00' } };
  let record = { medicalRecordId: 50, patientId: 7, bloodType: 'O+', heightCm: 165, weightKg: 62, allergies: 'Penicillin', pastDiagnoses: 'Previous diagnosis',
    primaryFamilyContact: { fullName: 'Trần Thị Mai', address: 'Địa chỉ & ghi chú <bổ sung>. '.repeat(18), phone: '0900000103' },
    chronicConditions: [{ conditionId: 1, conditionName: 'Saved condition', severity: 'Moderate', status: 'Active', diagnosedDate: '2020-01-01', notes: '' }],
    appointments: [], latestCompletedVisit: visit };
  let recordStatus = 200, pdfStatus = 200, medicineStatus = 200, heldPath = null, releaseOld;
  const prescription = { prescriptionId: 9, patientId: 7, doctorId: 2, appointmentId: 42, startDate: '2026-12-14', endDate: '2026-12-20', status: 'Active',
    items: [{ itemId: 1, medicineName: 'Medicine from selected visit', current: true, dosage: '1', unit: 'Viên', scheduleTimes: '08:00', durationDays: 7 },
      { itemId: 2, medicineName: 'RETIRED MEDICINE', current: false, dosage: '2', unit: 'Viên', scheduleTimes: '08:00', durationDays: 7 }] };
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.origin);
    if (!url.pathname.startsWith('/api/v1/')) return originalFetch(input, init);
    requests.push({ path: url.pathname, method: init?.method || 'GET', body: init?.body });
    if (url.pathname.endsWith('/medical-record.pdf')) return pdfStatus === 200 ? new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } }) : Response.json({ success: false, code: 'FORBIDDEN' }, { status: pdfStatus });
    if (url.pathname.endsWith('/prescriptions')) return medicineStatus === 200 ? Response.json({ success: true, payload: [prescription, { ...prescription, appointmentId: 99, items: [{ ...prescription.items[0], medicineName: 'OTHER VISIT MEDICINE' }] }] }) : Response.json({ success: false, code: 'FORBIDDEN' }, { status: medicineStatus });
    if (url.pathname.endsWith('/medical-record')) {
      if (heldPath === url.pathname) {
        heldPath = null;
        const heldRecord = { ...record, latestCompletedVisit: { ...visit, symptoms: 'STALE PATIENT NOTE' } };
        return new Promise(resolve => { releaseOld = () => resolve(Response.json({ success: true, payload: heldRecord })); });
      }
      if (recordStatus !== 200) return Response.json({ success: false, code: recordStatus === 404 ? 'NOT_FOUND' : 'FORBIDDEN' }, { status: recordStatus });
      if (init?.method === 'PUT') record = { ...record, ...JSON.parse(init.body) };
      return Response.json({ success: true, payload: record });
    }
    return Response.json({ success: false, code: 'NOT_FOUND' }, { status: 404 });
  };
  const field = name => container.querySelector(`[data-field="${name}"]`);
  const button = text => [...container.querySelectorAll('button')].find(e => (e.getAttribute('aria-label') || e.textContent).includes(text));
  const mount = async (id, key=id, profileError='') => {
    root.render(React.createElement('div', { key, 'data-test-mount': String(key) }, React.createElement(MedicalRecordTab,
      { patientId: String(id), profile: profileError ? null : { ...profile, patientId: id }, profileLoading: false, profileError, onRetryProfile: () => {} })));
    await wait(() => container.querySelector('[data-test-mount]')?.getAttribute('data-test-mount') === String(key));
  };
  try {
    await mount(7); await wait(() => container.innerText.includes('Saved disease course'));
    check(!container.querySelector('.dr-record-vitals'), 'omits the separate latest-vitals card');
    check(!requests.some(r => r.path.includes('/vitals/')), 'medical-record tab does not poll a separate vital source');
    check(container.innerText.includes('TT Y tế:') && container.innerText.includes('Chăm Sóc Sức Khỏe Người Cao Tuổi') && container.innerText.includes('Hồ sơ, phim, ảnh'), 'keeps approved center header and closing handover inventory');
    check(field('department').textContent.includes('Tim mạch'), 'department uses the selected examining doctor specialty');
    for (const value of ['II. LÝ DO VÀO VIỆN','TỔNG KẾT BỆNH ÁN','Saved clinical findings','Saved diagnosis','Saved conclusion','Saved patient advice','Saved condition']) check(container.innerText.includes(value), 'renders ' + value);
    check(!container.querySelector('[aria-label="Sửa bệnh Saved condition"]') && !button('Thêm bệnh'), 'record contains no condition-management controls');
    check(field('cccd').textContent.includes('012345678901'), 'CCCD readonly and continuous');
    check(!field('cccd').querySelector('input'), 'CCCD not editable');
    check(field('contact-name').textContent.includes('Trần Thị Mai, Địa chỉ & ghi chú <bổ sung>.'), 'primary name/address are escaped text');
    check(field('contact-phone').textContent.includes('0900000103'), 'relative phone comes from structured contact');
    check(!field('contact-name').textContent.includes('Nguyễn Thị Hà'), 'legacy contact does not replace primary');
    check(document.documentElement.scrollWidth <= innerWidth, 'long contact does not overflow the viewport');
    check(Math.abs(field('cccd').getBoundingClientRect().y-field('patient-phone').getBoundingClientRect().y)<2,'phone and CCCD share I.13 row');
    const referral=field('referral'); const parts=[...referral.children].map(e=>e.getBoundingClientRect());
    check(Math.max(...parts.map(r=>r.top))<Math.min(...parts.map(r=>r.bottom)), 'I.14 label/value/choices stay on one line');
    check(referral.querySelector('[aria-label="2. Tự đến"]').getAttribute('aria-checked')==='true','referral defaults to Tự đến');
    check(!field('pulse').textContent.includes('78'), 'visit pulse never borrows watch pulse');
    await wait(()=>container.innerText.includes('Medicine from selected visit'));
    check(!container.innerText.includes('OTHER VISIT MEDICINE')&&!container.innerText.includes('RETIRED MEDICINE'),'only current medicines from selected visit');
    let fakeTab={opener:{},location:{href:''},closed:false,close(){this.closed=true}};window.open=()=>fakeTab;
    button('Xem / In PDF').click();await wait(()=>fakeTab.location.href.startsWith('blob:'));check(fakeTab.opener===null,'opens actual PDF without opener');
    pdfStatus=403;await wait(()=>!button('Xem / In PDF').disabled);fakeTab={opener:{},location:{href:''},closed:false,close(){this.closed=true}};
    button('Xem / In PDF').click();await wait(()=>fakeTab.closed && container.querySelector('[role="alert"]'));check(!!container.querySelector('[role="alert"]'),'PDF permission error visible');pdfStatus=200;
    button('Cập nhật tiền sử và dị ứng').click();await wait(()=>container.querySelector('dialog[open]'));
    const textarea=container.querySelector('#mr-allergies');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(textarea,'Ampicillin');textarea.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,50));container.querySelector('dialog[open] form').requestSubmit();await wait(()=>!container.querySelector('dialog[open]'));
    check(container.innerText.includes('Ampicillin')&&container.innerText.includes('Saved disease course'),'history update preserves selected visit');
    check(field('contact-name').textContent.includes('Trần Thị Mai') && field('contact-phone').textContent.includes('0900000103'), 'history update preserves primary contact');
    const write=JSON.parse(requests.filter(r=>r.method==='PUT').at(-1).body);check(write.weightKg===62&&write.bloodType==='O+','history save preserves unedited values');
    await mount(7,'examining-doctor','Không được xem thông tin hành chính.');await wait(()=>container.innerText.includes('Saved disease course'));
    check(!!container.querySelector('.mrf-form')&&!button('Xem / In PDF').disabled,'authorized clinical read and server PDF survive denied profile read');
    check(button('Cập nhật tiền sử và dị ứng').disabled,'examining doctor cannot edit through unavailable profile');
    check(field('contact-name').textContent.includes('Trần Thị Mai') && field('contact-phone').textContent.includes('0900000103'), 'authorized contact survives denied profile read');
    record={...record,medicalRecordId:null,allergies:null,pastDiagnoses:null,weightKg:null,chronicConditions:[],latestCompletedVisit:null,primaryFamilyContact:null};profile.cccd=null;await mount(7,'empty');await wait(()=>field('cccd')&&!container.innerText.includes('Ampicillin'));
    check(field('contact-name').querySelector('.mrf-empty') && field('contact-phone').querySelector('.mrf-empty'), 'no primary leaves both fields blank despite legacy contact');
    check(!field('cccd').textContent.includes('Chưa ghi nhận')&&field('cccd').querySelector('.mrf-empty'),'missing CCCD stays blank');
    check(!container.innerText.includes('Examining Doctor')&&container.innerText.includes('Hồ sơ, phim, ảnh'),'no-visit still retains full form');
    for(const status of [403,404]){recordStatus=status;await mount(7,'error-'+status);await wait(()=>container.querySelector('[role="alert"]'));check(button('Xem / In PDF').disabled,'read failure '+status+' blocks export');check(!container.querySelector('.mrf-form'),'failed read does not become empty form');}recordStatus=200;
    record={...record,medicalRecordId:50,latestCompletedVisit:visit};medicineStatus=403;await mount(7,'medicine-error');await wait(()=>container.innerText.includes('Không tải được thuốc'));check(!!container.querySelector('[role="alert"]'),'prescription read failure remains visible');medicineStatus=200;
    record = { ...record, primaryFamilyContact: { fullName: 'Old patient relative', phone: '0900000103' } };
    heldPath='/api/v1/patients/7/medical-record';await mount(7,'old');await wait(()=>releaseOld);
    const releasePrevious = releaseOld;
    record = { ...record, patientId: 8, primaryFamilyContact: { fullName: 'Current patient relative', phone: '0900000104' } };
    await mount(8);await wait(()=>container.innerText.includes('Saved disease course'));releasePrevious();await new Promise(r=>setTimeout(r,120));check(!container.innerText.includes('STALE PATIENT NOTE'),'late result cannot overwrite another patient');
    check(field('contact-name').textContent.includes('Current patient relative') && !field('contact-name').textContent.includes('Old patient relative'), 'patient switch preserves the current relative');
    return {checks,requests:requests.length};
  } finally { root.unmount();container.remove();window.fetch=originalFetch;window.open=originalOpen;if(originalRoot)originalRoot.style.display=''; }
}
