import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { useAuth } from '../auth/auth-context'
import { ForgotPasswordScreen } from '../auth/ForgotPasswordScreen'
import { LoginScreen } from '../auth/LoginScreen'
import { RegisterElderlyScreen } from '../auth/RegisterElderlyScreen'
import { RegisterFamilyScreen } from '../auth/RegisterFamilyScreen'
import { RegisterPasswordScreen } from '../auth/RegisterPasswordScreen'
import { RegisterTypeScreen } from '../auth/RegisterTypeScreen'
import { LoadingView } from '../components/LoadingView'
import { CareStaffNavigator } from './CareStaffNavigator'
import { ElderlyNavigator } from './ElderlyNavigator'
import { FamilyNavigator } from './FamilyNavigator'
import type { GuestRoutes } from './routes'

const GuestStack = createNativeStackNavigator<GuestRoutes>()

/** Guests see the login screen; a logged-in user sees the navigator of their role. */
export function RootNavigator() {
  const { user, loading } = useAuth()

  if (loading) return <LoadingView />

  return (
    <NavigationContainer>
      {!user ? (
        <GuestStack.Navigator screenOptions={{ headerShown: false }}>
          <GuestStack.Screen name="Login" component={LoginScreen} />
          <GuestStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          <GuestStack.Screen name="RegisterType" component={RegisterTypeScreen} />
          <GuestStack.Screen name="RegisterElderly" component={RegisterElderlyScreen} />
          <GuestStack.Screen name="RegisterFamily" component={RegisterFamilyScreen} />
          <GuestStack.Screen name="RegisterPassword" component={RegisterPasswordScreen} />
        </GuestStack.Navigator>
      ) : user.role === 'ELDERLY' ? (
        <ElderlyNavigator />
      ) : user.role === 'FAMILY_MEMBER' ? (
        <FamilyNavigator />
      ) : user.role === 'NURSE' || user.role === 'CAREGIVER' ? (
        <CareStaffNavigator role={user.role} />
      ) : null}
    </NavigationContainer>
  )
}
