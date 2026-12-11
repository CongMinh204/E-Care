import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { ProfilePlaceholder } from '../common/ProfilePlaceholder'
import { ComingSoonScreen } from '../components/ComingSoonScreen'
import { useI18n } from '../i18n/context'
import { tabOptions } from './screenOptions'
import { tabIcon } from './tabIcon'

const Tab = createBottomTabNavigator()

/** Placeholder screens of nurses (care orders) and caregivers (caregiver tasks), built by module M5. */
export function CareStaffNavigator({ role }: { role: 'NURSE' | 'CAREGIVER' }) {
  const { t } = useI18n()
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen
        name="Work"
        component={ComingSoonScreen}
        options={{
          title: role === 'NURSE' ? t('tab.orders') : t('tab.tasks'),
          tabBarIcon: tabIcon('clipboard-outline'),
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
