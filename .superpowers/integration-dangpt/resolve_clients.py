from pathlib import Path
import re,subprocess
pattern=re.compile(r'^<<<<<<< HEAD\n(.*?)^=======\n(.*?)^>>>>>>> origin/dev_dangpt\n',re.M|re.S)
def resolve(p,choices):
 p=Path(p); choices=iter(choices)
 def replace(m):
  c=next(choices)
  return c(m[1],m[2]) if callable(c) else (m[1] if c=='ours' else m[2])
 p.write_text(pattern.sub(replace,p.read_text()))
def edit(p,old,new):
 p=Path(p);s=p.read_text();assert old in s,(p,old);p.write_text(s.replace(old,new,1))
m='05_Development/mobile/'
w='05_Development/web/'
resolve(m+'app.json',[lambda a,b:a.rstrip()+',\n'+b])
resolve(m+'package.json',[lambda a,b:a+b])
p=Path(m+'src/api/common/notifications.ts')
p.write_text(subprocess.check_output(['git','show','origin/dev_dangpt:'+str(p)],text=True))
resolve(m+'src/navigation/ElderlyNavigator.tsx',[lambda a,b:a+b,'theirs',lambda a,b:a.splitlines(keepends=True)[0]+b])
edit(m+'src/navigation/ElderlyNavigator.tsx',"import { ComingSoonScreen } from '../components/ComingSoonScreen'\n",'')
for name in ['ElderlyTabs','ElderlyNavigator']:
 edit(m+'src/navigation/ElderlyNavigator.tsx',f'function {name}() {{\n',f'function {name}() {{\n  const {{ t }} = useI18n()\n')
resolve(m+'src/navigation/FamilyNavigator.tsx',[lambda a,b:b.replace('function FamilyTabs()','function FamilyTabs({ people }: { people: ReturnType<typeof useBookablePatients> })'),lambda a,b:a.replace('      <Stack.Screen name="Appointments" component={AppointmentListScreen} options={{ title: t(\'appointment.listTitle\') }} />\n','')+b.splitlines(keepends=True)[1]])
edit(m+'src/navigation/FamilyNavigator.tsx',"import { ComingSoonScreen } from '../components/ComingSoonScreen'\n",'')
resolve(m+'src/family/HomeScreen.tsx',[lambda a,b:a+b,lambda a,b:a+'\n'+b[b.index("        <TouchableOpacity onPress={() => navigation.navigate('FamilyLinks')}"):]])
# Preserve the current dashboard and medication layout, using the shared notification screen.
p=Path(m+'src/elderly/ElderlyHomeScreen.tsx')
s=subprocess.check_output(['git','show','HEAD:'+str(p)],text=True)
s=s.replace('Alert, AppState, Modal,','Alert, AppState,')
s=s.replace("import { fetchNotifications, type NotificationList } from '../api/common/notifications';","import { NotificationBell } from '../components/NotificationBell';")
s=re.sub(r'  const \[showNotifications.*?  const \[bellRefresh[^\n]*\n','',s,flags=re.S)
s=re.sub(r'  useEffect\(\(\) => \{\n    if \(!focused\) return;\n    let active = true;\n    fetchNotifications\(\).*?  \}, \[focused, refresh, bellRefresh\]\);\n','',s,flags=re.S)
s=re.sub(r'  const unread = [^\n]*\n','',s)
s=re.sub(r'          <TouchableOpacity style=\{styles.headerButton\} accessibilityRole="button"\n            accessibilityLabel=\{unread.*?          </TouchableOpacity>','          <NotificationBell />',s,flags=re.S)
s=re.sub(r'      <Modal transparent visible=\{showNotifications\}.*?      </Modal>\n','',s,flags=re.S)
shortcuts='''          <View style={{ flexDirection: 'row', gap: 12 }}>
            <QuickActionButton icon="create-outline" iconColor={C.blue} iconBg={C.blueSoft}
              label="Báo triệu chứng" onPress={() => navigation.navigate('SymptomReport')} />
            <QuickActionButton icon="chatbubbles-outline" iconColor={C.green} iconBg={C.greenSoft}
              label="Phản hồi bác sĩ" onPress={() => navigation.navigate('SymptomHistory')} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <QuickActionButton icon="people-outline" iconColor={C.blue} iconBg={C.blueSoft}
              label="Người thân" onPress={() => navigation.navigate('FamilyLinks')} />
          </View>
'''
s=s.replace('          <RecentHeartRateSection samples={samples1m} />','          <RecentHeartRateSection samples={samples1m} />\n'+shortcuts)
p.write_text(s)
resolve(w+'src/app/router.tsx',['theirs'])
resolve(w+'src/app/layouts/WebLayout.tsx',['ours','ours'])
resolve(w+'src/css/doctor.css',[lambda a,b:a+'}\n\n'+b])
resolve(w+'src/doctor/PatientOverviewTab.tsx',['ours'])
edit(w+'src/doctor/PatientOverviewTab.tsx',"        const data = await fetchMyAppointments('ALL')\n        if (!active) return\n        setAppointment(selectNextPatientAppointment(data.items, patientId, new Date()))", """        const data = await fetchMyAppointments('ALL', { q: '', page: 0, size: 100 })
        if (!active) return
        const items = [...data.items]
        for (let page = 1; page < data.totalPages; page++) {
          const nextPage = await fetchMyAppointments('ALL', { q: '', page, size: 100 })
          if (!active) return
          items.push(...nextPage.items)
        }
        setAppointment(selectNextPatientAppointment(items, patientId, new Date()))""")
resolve(w+'src/doctor/ExamResultsTab.tsx',['theirs','theirs'])
edit(w+'src/doctor/ExamResultsTab.tsx',"{STATUS_TONE[a.status] ? t(statusKey) : a.status}","{a.status === 'Booked' && a.checkInTime ? t('results.status.Waiting')\n                          : STATUS_TONE[a.status] ? t(statusKey) : a.status}")
# Retain URL tabs and the patient agenda return state.
resolve(w+'src/doctor/PatientDetailPage.tsx',[lambda a,b:"import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'\n",lambda a,b:"  const { state } = useLocation()\n"+b.replace(": 'overview'",": state?.tab === 'record' ? 'record' : 'overview'").replace("setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true })","setSearchParams({ tab: next }, { replace: true, state })")])
for lang,label in [('vi','Chờ khám'),('en','Waiting')]:
 p=Path(w+'src/i18n/'+lang+'.ts');s=p.read_text();s=s.replace("  'results.status.Booked':",f"  'results.status.Waiting': '{label}',\n  'results.status.Booked':",1);p.write_text(s)
