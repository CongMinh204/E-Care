/* eslint-disable no-unused-expressions -- Run in the browser harness with an isolated test context. */
async (page) => {
  const base = 'http://127.0.0.1:5177/doctor/patients'
  const button = name => page.getByRole('button', { name, exact: true })
  const voice = page.getByRole('button', { name: /^Gọi qua E-Care/ })
  const sim = page.getByRole('dialog', { name: 'Gọi qua SIM' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(5000)
  let calls = 0
  const patient = { patientId: 7, patientCode: 'TEST07', fullName: 'Test Patient', phone: '090 000 0000', activeConditions: [] }
  await page.addInitScript(() => {
    localStorage.setItem('ecare.token', 'test')
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject() } })
  })
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    let payload = {}
    if (path === '/api/v1/auth/me') payload = { userId: 3, role: 'DOCTOR', fullName: 'Test Doctor' }
    if (path === '/api/v1/notifications') payload = { items: [], unreadCount: 0 }
    if (path === '/api/v1/doctor/patients') payload = [patient]
    if (path.endsWith('/medical-record')) payload = { patientId: 7, appointments: [] }
    if (path.endsWith('/vitals/latest-exam')) payload = null
    if (path.endsWith('/video-calls') && route.request().method() === 'POST') {
      calls++
      payload = { invitationId: 'unexpected-invitation' }
    }
    await route.fulfill({ json: { success: true, payload } })
  })
  await page.goto(base)
  await button('Gọi điện').click()
  await sim.waitFor()
  if (await voice.count()) throw Error('Unexpected app call option')
  await page.getByText('0900000000', { exact: true }).waitFor()
  await page.locator('dialog svg').getByText('Mã QR gọi qua SIM').waitFor({ state: 'attached' })
  await button('Sao chép').click()
  await page.getByText(/Hãy chọn và sao chép/).waitFor()
  if (await button('Ghi kết quả').count()) throw Error('Unexpected contact result action')
  await page.keyboard.press('Escape')
  await sim.waitFor({ state: 'detached' })
  await button('Gọi điện').click()
  await sim.waitFor()
  patient.phone = null
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.locator('dialog').waitFor({ state: 'detached' })
  await button('Gọi điện').click()
  await sim.getByText(/Chưa có số điện thoại hợp lệ/).waitFor()
  if (await sim.locator('svg title').count() || await voice.count()) throw Error('Invalid call options without a number')
  if (calls) throw Error('Unexpected call request')
  if (errors.length) throw Error(errors.join(', '))
}
