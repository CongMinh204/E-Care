import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { AppointmentListScreen } from '../elderly/AppointmentListScreen'
import { BookAppointmentScreen } from '../elderly/BookAppointmentScreen'
import { HomePlaceholder } from '../elderly/HomePlaceholder'
import { ComingSoonScreen } from '../components/ComingSoonScreen'
import { useI18n } from '../i18n/context'
import { stackOptions, tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()
const Stack = createNativeStackNavigator()

/** Tabs of the mock-up: Home, Vitals, Alerts, Services. Appointments open from the home screen. */
function FamilyTabs() {
  const { t } = useI18n()
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen
        name="Home"
        component={HomePlaceholder}
        options={{ title: t('tab.home'), headerShown: false, tabBarIcon: tabIcon('home-outline') }}
      />
      <Tab.Screen
        name="Vitals"
        component={ComingSoonScreen}
        options={{ title: t('tab.vitals'), tabBarIcon: tabIcon('pulse-outline') }}
      />
      <Tab.Screen
        name="Alerts"
        component={ComingSoonScreen}
        options={{ title: t('tab.alerts'), tabBarIcon: tabIcon('warning-outline') }}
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
  const { t } = useI18n()
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" component={FamilyTabs} options={{ headerShown: false }} />
      <Stack.Screen name="Appointments" component={AppointmentListScreen} options={{ title: t('appointment.listTitle') }} />
      <Stack.Screen name="BookAppointment" component={BookAppointmentScreen} options={{ title: t('appointment.bookTitle') }} />
    </Stack.Navigator>
  )
}
