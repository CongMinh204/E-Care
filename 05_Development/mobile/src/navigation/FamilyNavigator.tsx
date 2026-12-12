import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { AppointmentListScreen } from '../elderly/AppointmentListScreen'
import { BookAppointmentScreen } from '../elderly/BookAppointmentScreen'
import AlertsScreen from '../family/AlertsScreen'
import { useBookablePatients } from '../components/useBookablePatients'
import { FamilyPrescriptionScreen } from '../family/PrescriptionScreen'
import HomeScreen from '../family/HomeScreen'
import VitalsScreen from '../family/VitalsScreen'
import { ComingSoonScreen } from '../components/ComingSoonScreen'
import { useI18n } from '../i18n/context'
import { stackOptions, tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()
const Stack = createNativeStackNavigator()

/** Tabs of the mock-up: Home, Vitals, Alerts, Services. Appointments open from the home screen. */
function FamilyTabs({ people }: { people: ReturnType<typeof useBookablePatients> }) {
  const { t } = useI18n()
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen
        name="Home"
        options={{ title: t('tab.home'), headerShown: false, tabBarIcon: tabIcon('home-outline') }}
      >
        {({ navigation }) => <HomeScreen navigation={navigation} people={people} />}
      </Tab.Screen>
      <Tab.Screen
        name="Vitals"
        component={VitalsScreen}
        options={{ title: t('tab.vitals'), headerShown: false, tabBarIcon: tabIcon('pulse-outline') }}
      />
      <Tab.Screen
        name="Alerts"
        component={AlertsScreen}
        options={{ title: t('tab.alerts'), headerShown: false, tabBarIcon: tabIcon('warning-outline') }}
      />
      <Tab.Screen
        name="Services"
        component={ComingSoonScreen}
        options={{ title: t('tab.services'), tabBarIcon: tabIcon('heart-outline') }}
      />
    </Tab.Navigator>
  )
}

/** Screens of a family member (NN_ mock-ups). */
export function FamilyNavigator() {
  const people = useBookablePatients()
  const { t } = useI18n()
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" options={{ headerShown: false }}>
        {() => <FamilyTabs people={people} />}
      </Stack.Screen>
      <Stack.Screen name="FamilyPrescriptions" options={{ title: 'Đơn thuốc' }}>
        {() => <FamilyPrescriptionScreen people={people} />}
      </Stack.Screen>
      <Stack.Screen name="Appointments" component={AppointmentListScreen} options={{ title: t('appointment.listTitle') }} />
      <Stack.Screen name="BookAppointment" component={BookAppointmentScreen} options={{ title: t('appointment.bookTitle') }} />
    </Stack.Navigator>
  )
}
