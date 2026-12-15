import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider } from './src/auth/AuthProvider'
import { DialogHost } from './src/components/DialogHost'
import { RootNavigator } from './src/navigation/RootNavigator'

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
        <DialogHost />
        <StatusBar style="auto" />
      </AuthProvider>
    </SafeAreaProvider>
  )
}
