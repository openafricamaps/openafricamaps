/**
 * Un navigateur n'a pas de trousseau. La session vit le temps de l'onglet : un
 * client dans une fenêtre et un chauffeur dans une autre ne se mélangent pas.
 */
export const vault = {
  get: async (key: string) => sessionStorage.getItem(key),
  set: async (key: string, value: string) => sessionStorage.setItem(key, value),
  remove: async (key: string) => sessionStorage.removeItem(key),
};
