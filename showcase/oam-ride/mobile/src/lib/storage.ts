import * as SecureStore from 'expo-secure-store';

/** La session, dans le trousseau du téléphone. */
export const vault = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
