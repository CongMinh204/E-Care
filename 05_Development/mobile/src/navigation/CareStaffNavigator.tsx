import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { CaregiverTaskDetailScreen } from '../caregiver/CaregiverTaskDetailScreen'
import { CaregiverTasksScreen } from '../caregiver/CaregiverTasksScreen'
import { NotificationsScreen } from '../common/NotificationsScreen'
import { ProfilePlaceholder } from '../common/ProfilePlaceholder'
import { NotificationBell } from '../components/NotificationBell'
import { useI18n } from '../i18n/context'
import { NurseOrderDetailScreen } from '../nurse/NurseOrderDetailScreen'
import { NurseOrdersScreen } from '../nurse/NurseOrdersScreen'
import { stackOptions, tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()
const Stack = createNativeStackNavigator()

function CareStaffTabs({ role }: { role: 'NURSE' | 'CAREGIVER' }) {
  const { t } = useI18n()
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen
        name="Work"
        component={role === 'CAREGIVER' ? CaregiverTasksScreen : NurseOrdersScreen}
        options={{
          title: role === 'NURSE' ? 'Y lệnh chăm sóc' : 'Công việc của tôi',
          tabBarLabel: role === 'NURSE' ? t('tab.orders') : t('tab.tasks'),
          tabBarIcon: tabIcon('clipboard-outline'),
          headerRight: () => <NotificationBell variant="onLight" />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfilePlaceholder}
        options={{ title: t('tab.profile'), tabBarIcon: tabIcon('person-outline') }}
      />
    </Tab.Navigator>
  )
}

/** Screens of nurses (care orders) and caregivers (caregiver tasks), built by module M5. */
export function CareStaffNavigator({ role }: { role: 'NURSE' | 'CAREGIVER' }) {
  const { t } = useI18n()
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" options={{ headerShown: false }}>
        {() => <CareStaffTabs role={role} />}
      </Stack.Screen>
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: t('notif.title') }} />
      <Stack.Screen
        name="CaregiverTaskDetail"
        component={CaregiverTaskDetailScreen}
        options={{ title: 'Thực hiện công việc' }}
      />
      <Stack.Screen
        name="NurseOrderDetail"
        component={NurseOrderDetailScreen}
        options={{ title: 'Thực hiện y lệnh' }}
      />
    </Stack.Navigator>
  )
}
