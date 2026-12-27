// Le paquet ne décrit que sa porte d'entrée, pas ses fichiers.
declare module 'iconsax-react-native/dist/esm/*.js' {
  import type { Icon } from 'iconsax-react-native';
  const icon: Icon;
  export default icon;
}
