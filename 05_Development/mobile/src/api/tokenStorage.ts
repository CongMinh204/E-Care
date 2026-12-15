import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

// The login token is kept in the phone's secure storage. In the browser preview
// (expo start --web) SecureStore does not exist, so localStorage is used there.

const TOKEN_KEY = 'ecare.token'

export async function loadToken(): Promise<string | null> {
  if (Platform.OS === 'web') return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null
  return SecureStore.getItemAsync(TOKEN_KEY)
}

export async function saveToken(token: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    if (token) globalThis.localStorage?.setItem(TOKEN_KEY, token)
    else globalThis.localStorage?.removeItem(TOKEN_KEY)
    return
  }
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token)
  else await SecureStore.deleteItemAsync(TOKEN_KEY)
}
