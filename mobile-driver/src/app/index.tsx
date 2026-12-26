import { Redirect } from 'expo-router';
import { useAuth } from '../context/AuthContext';

export default function IndexGate() {
  const { isApprovedDriver, pendingStatus, pendingIdentifier } = useAuth();

  if (isApprovedDriver) {
    return <Redirect href="/(tabs)/radar" />;
  }

  if (pendingStatus || pendingIdentifier) {
    return <Redirect href="/(auth)/pending-approval" />;
  }

  return <Redirect href="/(auth)/login" />;
}
