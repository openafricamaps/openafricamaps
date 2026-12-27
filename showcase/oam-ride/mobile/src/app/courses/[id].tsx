import { useLocalSearchParams } from 'expo-router';
import { RideDetailScreen } from '@/features/shared/ride-detail';

export default function RidePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RideDetailScreen id={id} />;
}
