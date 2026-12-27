import type { Icon as IconType } from 'iconsax-react-native';
// Un import par icône : la porte d'entrée du paquet en charge 993, soit 9 Mo.
import ArrowLeft from 'iconsax-react-native/dist/esm/ArrowLeft.js';
import ArrowRight2 from 'iconsax-react-native/dist/esm/ArrowRight2.js';
import Call from 'iconsax-react-native/dist/esm/Call.js';
import Car from 'iconsax-react-native/dist/esm/Car.js';
import Clock from 'iconsax-react-native/dist/esm/Clock.js';
import CloseCircle from 'iconsax-react-native/dist/esm/CloseCircle.js';
import Danger from 'iconsax-react-native/dist/esm/Danger.js';
import DirectboxReceive from 'iconsax-react-native/dist/esm/DirectboxReceive.js';
import Edit2 from 'iconsax-react-native/dist/esm/Edit2.js';
import Eye from 'iconsax-react-native/dist/esm/Eye.js';
import EyeSlash from 'iconsax-react-native/dist/esm/EyeSlash.js';
import Gps from 'iconsax-react-native/dist/esm/Gps.js';
import GpsSlash from 'iconsax-react-native/dist/esm/GpsSlash.js';
import Lock1 from 'iconsax-react-native/dist/esm/Lock1.js';
import Location from 'iconsax-react-native/dist/esm/Location.js';
import LogoutCurve from 'iconsax-react-native/dist/esm/LogoutCurve.js';
import Map1 from 'iconsax-react-native/dist/esm/Map1.js';
import Moneys from 'iconsax-react-native/dist/esm/Moneys.js';
import Moon from 'iconsax-react-native/dist/esm/Moon.js';
import NoteText from 'iconsax-react-native/dist/esm/NoteText.js';
import Receipt21 from 'iconsax-react-native/dist/esm/Receipt21.js';
import Refresh from 'iconsax-react-native/dist/esm/Refresh.js';
import SearchNormal1 from 'iconsax-react-native/dist/esm/SearchNormal1.js';
import Star1 from 'iconsax-react-native/dist/esm/Star1.js';
import Sun1 from 'iconsax-react-native/dist/esm/Sun1.js';
import TickCircle from 'iconsax-react-native/dist/esm/TickCircle.js';
import User from 'iconsax-react-native/dist/esm/User.js';
import VolumeHigh from 'iconsax-react-native/dist/esm/VolumeHigh.js';
import VolumeSlash from 'iconsax-react-native/dist/esm/VolumeSlash.js';
import WifiSquare from 'iconsax-react-native/dist/esm/WifiSquare.js';
import { useColors } from './theme';

const ICONS = {
  back: ArrowLeft,
  next: ArrowRight2,
  call: Call,
  vehicle: Car,
  clock: Clock,
  close: CloseCircle,
  warning: Danger,
  download: DirectboxReceive,
  edit: Edit2,
  show: Eye,
  hide: EyeSlash,
  locate: Gps,
  lock: Lock1,
  noLocation: GpsSlash,
  place: Location,
  signOut: LogoutCurve,
  map: Map1,
  money: Moneys,
  night: Moon,
  note: NoteText,
  history: Receipt21,
  retry: Refresh,
  search: SearchNormal1,
  star: Star1,
  day: Sun1,
  done: TickCircle,
  person: User,
  sound: VolumeHigh,
  mute: VolumeSlash,
  network: WifiSquare,
} satisfies Record<string, IconType>;

export type IconName = keyof typeof ICONS;

/** Toujours décorative : le texte ou le libellé du bouton dit la même chose. */
export function Icon({
  name,
  size = 24,
  color,
  bold = false,
}: {
  name: IconName;
  size?: number;
  color?: string;
  bold?: boolean;
}) {
  const colors = useColors();
  const Shape = ICONS[name];
  return <Shape size={size} color={color ?? colors.text} variant={bold ? 'Bold' : 'Linear'} />;
}
