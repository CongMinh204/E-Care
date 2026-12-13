import { IncomingCall } from '../elderly/IncomingCall'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { AppointmentListScreen } from '../elderly/AppointmentListScreen'
import { BookAppointmentScreen } from '../elderly/BookAppointmentScreen'
import ElderlyHomeScreen from '../elderly/ElderlyHomeScreen'
import { MedicationScreen } from '../elderly/MedicationScreen'
import { PrescriptionScreen } from '../elderly/PrescriptionScreen'
import FallHistoryScreen from '../elderly/FallHistoryScreen'
import HealthScreen from '../elderly/HealthScreen'
import SymptomHistoryScreen from '../elderly/SymptomHistoryScreen'
import SymptomReportScreen from '../elderly/SymptomReportScreen'
import { ComingSoonScreen } from '../components/ComingSoonScreen'
import { stackOptions, tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()
const Stack = createNativeStackNavigator()

/** Tabs of the mock-up: Home, Medication, Appointments, Services. */
function ElderlyTabs() {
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
        component={ComingSoonScreen}
        options={{ title: 'Dịch vụ', tabBarIcon: tabIcon('heart-outline') }}
      />
    </Tab.Navigator>
  )
}

/** Screens of the elderly user (ND_ mock-ups). */
export function ElderlyNavigator() {
  return (
    <>
      <IncomingCall />
      <Stack.Navigator screenOptions={stackOptions}>
        <Stack.Screen name="Main" component={ElderlyTabs} options={{ headerShown: false }} />
        <Stack.Screen name="Prescriptions" component={PrescriptionScreen} options={{ title: 'Đơn thuốc' }} />
        <Stack.Screen name="BookAppointment" component={BookAppointmentScreen} options={{ title: 'Đặt lịch khám' }} />
        <Stack.Screen name="Health" component={HealthScreen} options={{ headerShown: false }} />
        <Stack.Screen name="FallHistory" component={FallHistoryScreen} options={{ headerShown: false }} />
        <Stack.Screen name="SymptomHistory" component={SymptomHistoryScreen} options={{ headerShown: false }} />
        <Stack.Screen name="SymptomReport" component={SymptomReportScreen} options={{ headerShown: false }} />
      </Stack.Navigator>
    </>
  )
}
