import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider } from './src/auth/AuthProvider'
import { DialogHost } from './src/components/DialogHost'
import { I18nProvider } from './src/i18n/I18nProvider'
import { RootNavigator } from './src/navigation/RootNavigator'

export default function App() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AuthProvider>
          <RootNavigator />
          <DialogHost />
          <StatusBar style="auto" />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  )
}
