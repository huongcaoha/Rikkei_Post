import { Redirect } from 'expo-router';
import { useAuth } from '../context/AuthContext';

export default function IndexRedirect() {
  const { user } = useAuth();
  if (user) {
    return <Redirect href="/(tabs)/dashboard" />;
  }
  return <Redirect href="/(auth)/login" />;
}
