import { useNavigation } from '@react-navigation/native'
import { Pressable, StyleSheet } from 'react-native'
import { useAuth } from '../auth/auth-context'
import { Avatar } from './Avatar'

/** The user's initials in the blue header of a home screen; opens the profile screen. */
export function ProfileAvatarButton() {
  const { user } = useAuth()
  const navigation = useNavigation<any>()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Profile"
      onPress={() => navigation.navigate('Profile')}
      hitSlop={6}
      style={styles.button}
    >
      <Avatar name={user?.fullName ?? ''} size={44} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { borderRadius: 22, backgroundColor: '#fff' },
})
