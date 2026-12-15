import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { CaregiverTaskDetailScreen } from '../caregiver/CaregiverTaskDetailScreen'
import { CaregiverTasksScreen } from '../caregiver/CaregiverTasksScreen'
import { EditProfileScreen } from '../common/EditProfileScreen'
import { ProfileScreen } from '../common/ProfileScreen'
import { stackOptions, tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()
const Stack = createNativeStackNavigator()

function CareStaffTabs() {
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen
        name="Work"
        component={CaregiverTasksScreen}
        options={{
          title: 'Công việc của tôi',
          tabBarLabel: 'Công việc',
          tabBarIcon: tabIcon('clipboard-outline'),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'Cá nhân', tabBarIcon: tabIcon('person-outline') }}
      />
    </Tab.Navigator>
  )
}

/** Screens of caregivers (caregiver tasks), built by module M5. */
export function CareStaffNavigator() {
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" component={CareStaffTabs} options={{ headerShown: false }} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: 'Chỉnh sửa hồ sơ' }} />
      <Stack.Screen
        name="CaregiverTaskDetail"
        component={CaregiverTaskDetailScreen}
        options={{ title: 'Thực hiện công việc' }}
      />
    </Stack.Navigator>
  )
}
