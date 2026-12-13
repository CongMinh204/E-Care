import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { CaregiverTaskDetailScreen } from '../caregiver/CaregiverTaskDetailScreen'
import { CaregiverTasksScreen } from '../caregiver/CaregiverTasksScreen'
import { EditProfileScreen } from '../common/EditProfileScreen'
import { ProfileScreen } from '../common/ProfileScreen'
import { useI18n } from '../i18n/context'
import { stackOptions, tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()
const Stack = createNativeStackNavigator()

function CareStaffTabs() {
  const { t } = useI18n()
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen
        name="Work"
        component={CaregiverTasksScreen}
        options={{
          title: 'Công việc của tôi',
          tabBarLabel: t('tab.tasks'),
          tabBarIcon: tabIcon('clipboard-outline'),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: t('tab.profile'), tabBarIcon: tabIcon('person-outline') }}
      />
    </Tab.Navigator>
  )
}

/** Screens of caregivers (caregiver tasks), built by module M5. */
export function CareStaffNavigator() {
  const { t } = useI18n()
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" component={CareStaffTabs} options={{ headerShown: false }} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: t('profile.editTitle') }} />
      <Stack.Screen
        name="CaregiverTaskDetail"
        component={CaregiverTaskDetailScreen}
        options={{ title: 'Thực hiện công việc' }}
      />
    </Stack.Navigator>
  )
}
