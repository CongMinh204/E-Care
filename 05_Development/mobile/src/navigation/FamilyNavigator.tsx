import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { AppointmentDetailScreen } from '../elderly/AppointmentDetailScreen'
import { AppointmentListScreen } from '../elderly/AppointmentListScreen'
import { BookAppointmentScreen } from '../elderly/BookAppointmentScreen'
import { CareServicesScreen } from '../elderly/CareServicesScreen'
import { FamilyLinksScreen } from '../elderly/FamilyLinksScreen'
import { RequestCareTaskScreen } from '../elderly/RequestCareTaskScreen'
import AlertsScreen from '../family/AlertsScreen'
import { useBookablePatients } from '../components/useBookablePatients'
import { FamilyPrescriptionScreen } from '../family/PrescriptionScreen'
import HomeScreen from '../family/HomeScreen'
import VitalsScreen from '../family/VitalsScreen'
import { EditProfileScreen } from '../common/EditProfileScreen'
import { NotificationsScreen } from '../common/NotificationsScreen'
import { ProfileScreen } from '../common/ProfileScreen'
import { stackOptions, tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()
const Stack = createNativeStackNavigator()

/**
 * Tabs: Home, Vitals, Appointments, Alerts, Services. Appointments has its own tab so that the family member
 * finds it without scrolling the home screen (the home card opens the same tab).
 */
function FamilyTabs({ people }: { people: ReturnType<typeof useBookablePatients> }) {
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen
        name="Home"
        options={{ title: 'Trang chủ', headerShown: false, tabBarIcon: tabIcon('home-outline') }}
      >
        {({ navigation }) => <HomeScreen navigation={navigation} people={people} />}
      </Tab.Screen>
      <Tab.Screen
        name="Vitals"
        component={VitalsScreen}
        options={{ title: 'Chỉ số', headerShown: false, tabBarIcon: tabIcon('pulse-outline') }}
      />
      <Tab.Screen
        name="Appointments"
        component={AppointmentListScreen}
        options={{ title: 'Lịch khám', tabBarLabel: 'Lịch khám', tabBarIcon: tabIcon('calendar-outline') }}
      />
      <Tab.Screen
        name="Alerts"
        component={AlertsScreen}
        options={{ title: 'Cảnh báo', headerShown: false, tabBarIcon: tabIcon('warning-outline') }}
      />
      <Tab.Screen
        name="Services"
        component={CareServicesScreen}
        options={{ title: 'Dịch vụ chăm sóc', tabBarLabel: 'Dịch vụ', tabBarIcon: tabIcon('heart-outline') }}
      />
    </Tab.Navigator>
  )
}

/** Screens of a family member (NN_ mock-ups). */
export function FamilyNavigator() {
  const people = useBookablePatients()
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" options={{ headerShown: false }}>
        {() => <FamilyTabs people={people} />}
      </Stack.Screen>
      <Stack.Screen name="FamilyPrescriptions" options={{ title: 'Đơn thuốc' }}>
        {() => <FamilyPrescriptionScreen people={people} />}
      </Stack.Screen>
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Thông báo' }} />
      <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Hồ sơ của tôi' }} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: 'Chỉnh sửa hồ sơ' }} />
      <Stack.Screen name="BookAppointment" component={BookAppointmentScreen} options={{ title: 'Đặt lịch khám' }} />
      <Stack.Screen
        name="AppointmentDetail"
        component={AppointmentDetailScreen}
        options={{ title: 'Chi tiết lịch khám' }}
      />
      <Stack.Screen name="RequestCareTask" component={RequestCareTaskScreen} options={{ title: 'Đặt dịch vụ chăm sóc' }} />
      <Stack.Screen name="FamilyLinks" component={FamilyLinksScreen} options={{ title: 'Liên kết người cao tuổi' }} />
    </Stack.Navigator>
  )
}
