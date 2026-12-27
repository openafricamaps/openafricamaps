import { useLocalSearchParams } from 'expo-router';
import { SearchScreen } from '@/features/client/search';

export default function SearchPage() {
  const { pour } = useLocalSearchParams<{ pour?: string }>();
  return <SearchScreen end={pour === 'pickup' ? 'pickup' : 'dropoff'} />;
}
