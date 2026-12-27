/**
 * La cible web sert à la démonstration : un client et un chauffeur dans deux
 * fenêtres ne partent pas du même endroit. `/?position=12.64,-8.00` place cette
 * fenêtre, et `/?position=gps` lui rend la vraie position. L'onglet s'en souvient.
 */
export function placeFromAddress(): string | null {
  const asked = new URLSearchParams(location.search).get('position');
  if (asked) sessionStorage.setItem('position', asked);
  return sessionStorage.getItem('position');
}
