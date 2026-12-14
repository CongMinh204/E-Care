import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { AppointmentDetailScreen } from '../elderly/AppointmentDetailScreen'
import { AppointmentListScreen } from '../elderly/AppointmentListScreen'
import { BookAppointmentScreen } from '../elderly/BookAppointmentScreen'
import { CareServicesScreen } from '../elderly/CareServicesScreen'
import ElderlyHomeScreen from '../elderly/ElderlyHomeScreen'
import { MedicationScreen } from '../elderly/MedicationScreen'
import { PrescriptionScreen } from '../elderly/PrescriptionScreen'
import FallHistoryScreen from '../elderly/FallHistoryScreen'
import { FamilyLinksScreen } from '../elderly/FamilyLinksScreen'
import HealthScreen from '../elderly/HealthScreen'
import { RequestCareTaskScreen } from '../elderly/RequestCareTaskScreen'
import SymptomHistoryScreen from '../elderly/SymptomHistoryScreen'
import SymptomReportScreen from '../elderly/SymptomReportScreen'
import { EditProfileScreen } from '../common/EditProfileScreen'
import { IncomingVideoCall } from '../elderly/IncomingVideoCall'
import { NotificationsScreen } from '../common/NotificationsScreen'
import { ProfileScreen } from '../common/ProfileScreen'
import { useI18n } from '../i18n/context'
import { stackOptions, tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()
const Stack = createNativeStackNavigator()

/** Tabs of the mock-up: Home, Medication, Appointments, Services. */
function ElderlyTabs() {
  const { t } = useI18n()
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen
        name="Home"
        component={ElderlyHomeScreen}
        options={{ title: 'Trang chủ', headerShown: false, tabBarIcon: tabIcon('home-outline') }}
      />
      <Tab.Screen
        name="Medication"
        component={MedicationScreen}
        options={{ title: 'Lịch uống thuốc', tabBarLabel: 'Thuốc', tabBarIcon: tabIcon('medkit-outline') }}
      />
      <Tab.Screen
        name="Appointments"
        component={AppointmentListScreen}
        options={{ title: 'Lịch khám', tabBarLabel: 'Lịch khám', tabBarIcon: tabIcon('calendar-outline') }}
      />
      <Tab.Screen
        name="Services"
        component={CareServicesScreen}
        options={{ title: 'Dịch vụ chăm sóc', tabBarLabel: t('tab.services'), tabBarIcon: tabIcon('heart-outline') }}
      />
    </Tab.Navigator>
  )
}

/** Screens of the elderly user (ND_ mock-ups). */
export function ElderlyNavigator() {
  const { t } = useI18n()
  return (
    <>
    <IncomingVideoCall />
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" component={ElderlyTabs} options={{ headerShown: false }} />
      <Stack.Screen name="Prescriptions" component={PrescriptionScreen} options={{ title: 'Đơn thuốc' }} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: t('notif.title') }} />
      <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: t('profile.title') }} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: t('profile.editTitle') }} />
      <Stack.Screen name="BookAppointment" component={BookAppointmentScreen} options={{ title: t('appointment.bookTitle') }} />
      <Stack.Screen
        name="AppointmentDetail"
        component={AppointmentDetailScreen}
        options={{ title: t('appointment.detailTitle') }}
      />
      <Stack.Screen name="RequestCareTask" component={RequestCareTaskScreen} options={{ title: 'Đặt dịch vụ chăm sóc' }} />
      <Stack.Screen name="FamilyLinks" component={FamilyLinksScreen} options={{ title: 'Người thân' }} />
      <Stack.Screen name="Health" component={HealthScreen} options={{ title: 'Chỉ số sức khỏe' }} />
      <Stack.Screen name="FallHistory" component={FallHistoryScreen} options={{ title: 'Lịch sử té ngã và SOS' }} />
      <Stack.Screen name="SymptomHistory" component={SymptomHistoryScreen} options={{ title: 'Triệu chứng và phản hồi' }} />
      <Stack.Screen name="SymptomReport" component={SymptomReportScreen} options={{ title: 'Báo triệu chứng' }} />
    </Stack.Navigator>
    </>
  )
}
