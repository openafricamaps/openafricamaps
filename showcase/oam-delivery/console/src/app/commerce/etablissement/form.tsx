'use client';

import type { Hours, Motif, OwnShop, Point, ShopKind } from '@contract';
import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { MapSource } from '@/components/map/delivery-map';
import { MotifPicker } from '@/components/motif-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { phone as readable, SHOP_KIND } from '@/lib/format';
import { saveShop } from '@/server/actions';
import { HoursField } from './hours';
import { SpotField } from './spot';

const WEEK: Hours = Array.from({ length: 7 }, () => [{ from: '08:00', to: '20:00' }]);

export function ShopForm({ shop, phone, source }: { shop: OwnShop | null; phone: string; source: MapSource }) {
  const [kind, setKind] = useState<ShopKind>(shop?.kind ?? 'restaurant');
  const [motif, setMotif] = useState<Motif>(shop?.motif ?? 'rice');
  const [name, setName] = useState(shop?.name ?? '');
  const [spot, setSpot] = useState<Point | null>(shop ? { latitude: shop.place.latitude, longitude: shop.place.longitude } : null);
  const [hours, setHours] = useState(shop?.hours ?? WEEK);
  const [zoneMinutes, setZoneMinutes] = useState(shop?.zoneMinutes ?? 15);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const moved = !!shop && !!spot && (spot.latitude !== shop.place.latitude || spot.longitude !== shop.place.longitude);
  // La zone dessinée est celle du serveur : elle ne vaut plus dès qu'on touche au point ou au temps.
  const zone = shop && !moved && zoneMinutes === shop.zoneMinutes ? shop.zone : null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!spot) return setError({ message: 'Touchez la carte à l’endroit de votre porte.', field: 'spot' });
    const form = new FormData(event.currentTarget);
    start(async () => {
      const outcome = await saveShop({
        name,
        kind,
        motif,
        description: String(form.get('description')).trim() || null,
        phone: String(form.get('phone')),
        hours,
        prepMinutes: Number(form.get('prepMinutes')),
        zoneMinutes,
        spot: { ...spot, name: String(form.get('landmark')).trim() || null, note: null },
      });
      if (!outcome.ok) return setError(outcome);
      setError(null);
      toast.success(shop ? 'Établissement enregistré.' : 'Demande envoyée à l’équipe.');
    });
  };

  return (
    <form onSubmit={submit} className="mt-7 grid items-start gap-x-12 gap-y-10 lg:grid-cols-2">
      <div className="grid gap-10">
        <Part title="L’enseigne">
          <div className="grid gap-1.5">
            <Label htmlFor="name">Nom du commerce</Label>
            <Input id="name" required minLength={2} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="kind">Type</Label>
              <Select value={kind} onValueChange={(next) => setKind(next as ShopKind)}>
                <SelectTrigger id="kind" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(SHOP_KIND).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="phone">Téléphone du comptoir</Label>
              <Input id="phone" name="phone" type="tel" required defaultValue={readable(shop?.phone ?? phone)} aria-invalid={error?.field === 'phone'} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="description">En une phrase (facultatif)</Label>
            <Textarea id="description" name="description" rows={2} maxLength={160} defaultValue={shop?.description ?? ''} />
          </div>
          <fieldset>
            <legend className="mb-2 font-medium">Dessin de l’enseigne</legend>
            <MotifPicker value={motif} onChange={setMotif} label="Dessin de l’enseigne" />
          </fieldset>
        </Part>
        <Part title="Les horaires">
          <HoursField value={hours} onChange={setHours} />
          <p className="text-muted-foreground text-[13px]">Fermer après minuit s’écrit 18:00 à 02:00. Toute la journée : 00:00 à 00:00.</p>
          <div className="grid max-w-60 gap-1.5">
            <Label htmlFor="prepMinutes">Temps de préparation habituel (min)</Label>
            <Input id="prepMinutes" name="prepMinutes" type="number" required min={0} max={180} step={5} defaultValue={shop?.prepMinutes ?? 15} />
          </div>
        </Part>
      </div>
      <Part title="La porte et la zone">
        <SpotField value={spot} onChange={setSpot} zone={zone} motif={motif} source={source} name={name} />
        <div className="grid gap-1.5">
          <Label htmlFor="landmark">Repère à dire au livreur (facultatif)</Label>
          <Input id="landmark" name="landmark" maxLength={60} placeholder="À côté de la pharmacie" defaultValue={shop && shop.place.label !== shop.place.area ? shop.place.label : ''} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="zoneMinutes">Je livre jusqu’à {zoneMinutes} minutes de moto</Label>
          <input id="zoneMinutes" type="range" min={5} max={40} step={1} value={zoneMinutes} onChange={(event) => setZoneMinutes(Number(event.target.value))} className="accent-primary h-6 w-full cursor-pointer" />
          <p className="text-muted-foreground text-[13px]">
            {zone
              ? 'La zone rose est calculée par OpenAfricaMaps avec les vraies routes.'
              : 'La nouvelle zone sera calculée avec les vraies routes à l’enregistrement.'}
          </p>
        </div>
        {error && (
          <p role="alert" className="bg-destructive-soft text-destructive rounded-lg px-4 py-3 font-semibold">
            {error.message}
          </p>
        )}
        <Button type="submit" size="lg" disabled={pending} className="justify-self-start">
          {pending ? 'Calcul de la zone…' : shop ? 'Enregistrer' : 'Envoyer à l’équipe'}
        </Button>
      </Part>
    </form>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="grid gap-4">
    <h2 className="sign text-lg">{title}</h2>
    {children}
  </section>
);
