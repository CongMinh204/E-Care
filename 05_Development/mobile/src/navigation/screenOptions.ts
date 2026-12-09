import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs'
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack'
import { colors } from '../components/theme'

export const tabOptions: BottomTabNavigationOptions = {
  tabBarActiveTintColor: colors.primary,
  tabBarInactiveTintColor: colors.textMuted,
  headerTitleStyle: { fontWeight: '700', color: colors.text },
}

export const stackOptions: NativeStackNavigationOptions = {
  headerTitleStyle: { fontWeight: '700', color: colors.text },
  headerTintColor: colors.text,
  headerBackButtonDisplayMode: 'minimal',
}
