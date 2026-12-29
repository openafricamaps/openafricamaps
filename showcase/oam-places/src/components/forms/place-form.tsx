'use client';

import { Check, Clock, ExternalLink, MapPin, Store } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { sendEdit, sendNewPlace } from '@/app/actions/contributions';
import { Switch } from '@/components/keyframery/switch';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { CategoryTile } from '@/components/ui/category-tile';
import { FieldError, FieldLegend, FieldSet } from '@/components/ui/field';
import { IconTile } from '@/components/ui/icon-tile';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import { LinkButton } from '@/components/ui/button-styles';
import { CATEGORIES, CATEGORY_SLUGS, categoryName } from '@/domain/categories';
import { FIELD_NAMES, changedFields, type PlaceFields } from '@/domain/contribution';
import { parseHours, writeHours, type Week } from '@/domain/opening-hours';
import { placePath, type Place, type Position } from '@/domain/place';
import type { Tone } from '@/domain/tones';
import { formatDistance } from '@/lib/format';
import type { MapsConfig } from '@/server/maps';
import { Field, Select, TextArea, TextInput } from './field';
import { HoursEditor } from './hours-editor';
import { PointPicker } from './point-picker';

const CLOSED_WEEK: Week = Array.from({ length: 7 }, () => []);

interface Draft {
  name: string;
  category: string;
  point: Position | null;
  landmark: string;
  phone: string;
  website: string;
  week: Week | null;
}

const draftOf = (fields: PlaceFields | null): Draft => ({
  name: fields?.name ?? '',
  category: fields?.category ?? '',
  point: fields ? { latitude: fields.latitude, longitude: fields.longitude } : null,
  landmark: fields?.landmark ?? '',
  phone: fields?.phone ?? '',
  website: fields?.website ?? '',
  week: parseHours(fields?.openingHours),
});

const clean = (text: string) => text.trim().replace(/\s+/g, ' ') || null;

/** Les mêmes champs servent à ajouter un lieu et à corriger une fiche. */
export function PlaceForm({
  maps,
  center,
  editing,
}: {
  maps: MapsConfig;
  center: Position;
  /** Le lieu à corriger ; absent pour un nouveau lieu. */
  editing?: { id: string; fields: PlaceFields };
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => draftOf(editing?.fields ?? null));
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState<{ message: string; fields?: Record<string, string> } | null>(null);
  const [twins, setTwins] = useState<Place[] | null>(null);
  const [sent, setSent] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const twinsTitle = useRef<HTMLHeadingElement>(null);
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));

  useEffect(() => {
    if (sent) top.current?.focus();
  }, [sent]);
  useEffect(() => {
    if (twins) twinsTitle.current?.focus();
  }, [twins]);

  const oldHours = editing?.fields.openingHours ?? null;
  const unreadableHours = oldHours !== null && parseHours(oldHours) === null;

  const fields = {
    name: clean(draft.name) ?? '',
    category: draft.category,
    latitude: draft.point?.latitude,
    longitude: draft.point?.longitude,
    landmark: clean(draft.landmark),
    phone: clean(draft.phone),
    website: clean(draft.website),
    // Des horaires illisibles, laissés tels quels, ne sont pas une correction.
    openingHours: draft.week ? writeHours(draft.week) : unreadableHours ? oldHours : null,
  };
  const changed = editing ? changedNames(editing.fields, fields as PlaceFields) : [];

  const send = async (confirmedNotDuplicate = false) => {
    setProblem(null);
    if (!draft.point) {
      setProblem({ message: 'Vérifiez les champs signalés.', fields: { latitude: 'Placez le lieu sur la carte.' } });
      return;
    }
    const result = editing
      ? await sendEdit({
        placeId: editing.id,
        fields: Object.fromEntries(changed.map((name) => [name, fields[name]])),
        message,
      })
      : await sendNewPlace({ fields, message, confirmedNotDuplicate });
    if (!result.ok) {
      setTwins(null);
      setProblem(result);
      return;
    }
    if (result.value.status === 'look_alikes') {
      setTwins(result.value.places);
      return;
    }
    setSent(true);
    router.refresh();
  };

  if (sent) {
    return (
      <div className="rise py-6">
        <IconTile tone="feuille" className="size-14 rounded-full bg-tone text-tone-ink [&_svg]:size-7">
          <Check />
        </IconTile>
        <h2 ref={top} tabIndex={-1} className="title mt-5 text-2xl outline-none">
          Merci, c’est envoyé
        </h2>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          {editing
            ? 'Une personne de l’équipe compare votre correction à la fiche, puis vous répond.'
            : 'Une personne de l’équipe vérifie le lieu. Il entre dans le guide dès qu’elle l’accepte.'}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <LinkButton href="/mes-contributions">Suivre mes contributions</LinkButton>
          {editing ? (
            <LinkButton href={placePath({ id: editing.id, name: editing.fields.name })} look="outline">
              Revenir à la fiche
            </LinkButton>
          ) : (
            <Button
              look="outline"
              onClick={() => {
                setDraft(draftOf(null));
                setMessage('');
                setTwins(null);
                setSent(false);
              }}
            >
              Ajouter un autre lieu
            </Button>
          )}
        </div>
      </div>
    );
  }

  const errors = problem?.fields ?? {};
  return (
    <form
      noValidate
      onSubmit={(event) => event.preventDefault()}
      className="space-y-4"
      aria-label={editing ? 'Correction de la fiche' : 'Nouveau lieu'}
    >
      <Part icon={<MapPin />} tone="terre" title={editing ? 'Sa place sur la carte' : 'Où est-ce ?'}>
        <div>
          <PointPicker
            maps={maps}
            center={center}
            point={draft.point}
            original={editing && { latitude: editing.fields.latitude, longitude: editing.fields.longitude }}
            error={errors.latitude}
            onChange={(point) => {
              set({ point });
              setTwins(null);
            }}
          />
        </div>
        <Field
          label="Repère"
          optional
          help="Ce que vous diriez à un ami : « en face de la mairie », « derrière le marché »."
          error={errors.landmark}
        >
          {(control) => (
            <TextInput
              {...control}
              maxLength={160}
              value={draft.landmark}
              onChange={(event) => set({ landmark: event.target.value })}
            />
          )}
        </Field>
      </Part>

      <Part icon={<Store />} tone="fleuve" title="Le lieu">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nom" error={errors.name}>
            {(control) => (
              <TextInput
                {...control}
                required
                maxLength={120}
                autoComplete="off"
                value={draft.name}
                onChange={(event) => {
                  set({ name: event.target.value });
                  setTwins(null);
                }}
              />
            )}
          </Field>
          <Field label="Catégorie" error={errors.category}>
            {(control) => (
              <div className="flex gap-2.5">
                {draft.category && <CategoryTile category={draft.category} className="size-11 md:size-10" />}
                <div className="min-w-0 flex-1 *:w-full">
                  <Select
                    {...control}
                    required
                    value={draft.category}
                    onChange={(event) => set({ category: event.target.value })}
                  >
                    <option value="" disabled>
                      Choisir
                    </option>
                    {draft.category && !(CATEGORY_SLUGS as string[]).includes(draft.category) && (
                      <option value={draft.category}>{categoryName(draft.category)}</option>
                    )}
                    {CATEGORY_SLUGS.map((slug) => (
                      <option key={slug} value={slug}>
                        {CATEGORIES[slug].one}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            )}
          </Field>
          <Field label="Téléphone" optional error={errors.phone}>
            {(control) => (
              <TextInput
                {...control}
                type="tel"
                inputMode="tel"
                maxLength={30}
                autoComplete="off"
                value={draft.phone}
                onChange={(event) => set({ phone: event.target.value })}
              />
            )}
          </Field>
          <Field label="Site web" optional error={errors.website}>
            {(control) => (
              <TextInput
                {...control}
                type="url"
                inputMode="url"
                maxLength={200}
                autoComplete="off"
                value={draft.website}
                onChange={(event) => set({ website: event.target.value })}
              />
            )}
          </Field>
        </div>
      </Part>

      <Part icon={<Clock />} tone="feuille" title="Horaires">
        <Label className="min-h-11 w-fit cursor-pointer gap-3">
          <Switch
            checked={draft.week !== null}
            onCheckedChange={(known) =>
              set({ week: known ? (parseHours(oldHours) ?? CLOSED_WEEK.map(() => [{ start: 480, end: 1080 }])) : null })
            }
          />
          Je connais les horaires
        </Label>
        {unreadableHours && !draft.week && (
          <p className="text-sm text-muted-foreground">Aujourd’hui sur la fiche : {oldHours}</p>
        )}
        {errors.openingHours && (
          <FieldError>{errors.openingHours}</FieldError>
        )}
        {draft.week && (
          <div className="rise">
            <HoursEditor week={draft.week} onChange={(week) => set({ week })} />
          </div>
        )}
      </Part>

      <Card className="px-5 py-5 sm:px-6">
        <Field
          label="Un mot pour l’équipe"
          optional
          help="Comment vous le savez, ce qui a changé. Ce texte n’est pas publié."
          error={errors.message}
        >
          {(control) => (
            <TextArea
              {...control}
              rows={3}
              maxLength={600}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
          )}
        </Field>
      </Card>

      {twins && (
        <section aria-labelledby="titre-doublons" className="rise">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>
                <h2 id="titre-doublons" ref={twinsTitle} tabIndex={-1} className="title text-lg outline-none">
                  Est-ce l’un de ces lieux ?
                </h2>
              </CardTitle>
              <CardDescription>Si oui, ouvrez sa fiche et corrigez-la. Sinon, envoyez le vôtre.</CardDescription>
            </CardHeader>
            <CardContent className="px-3">
              <ul>
                {twins.map((place) => (
                  <li key={place.id}>
                    <Item asChild size="sm" className="flex-nowrap px-3">
                      <a href={placePath(place)} target="_blank" rel="noopener">
                        <ItemMedia>
                          <CategoryTile category={place.category} />
                        </ItemMedia>
                        <ItemContent className="gap-0">
                          <ItemTitle>{place.name}</ItemTitle>
                          <ItemDescription>
                            {categoryName(place.category)}
                            {place.distanceMeters !== null && `, à ${formatDistance(place.distanceMeters)} de votre point`}
                          </ItemDescription>
                        </ItemContent>
                        <ExternalLink aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                        <span className="sr-only">(nouvel onglet)</span>
                      </a>
                    </Item>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button onClick={() => send(true)}>Non, c’est un autre lieu</Button>
            </CardFooter>
          </Card>
        </section>
      )}

      {!twins && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-3">
          <Button type="submit" disabled={!!editing && changed.length === 0} onClick={() => send()}>
            {editing ? 'Envoyer la correction' : 'Envoyer le lieu'}
          </Button>
          {editing && (
            <p className="text-sm text-muted-foreground" role="status">
              {changed.length === 0
                ? 'Rien n’a changé pour l’instant.'
                : `Change : ${[...new Set(changed.map((name) => FIELD_NAMES[name]))].join(', ').toLowerCase()}`}
            </p>
          )}
          {problem && (
            <FieldError className="w-full">{problem.message}</FieldError>
          )}
        </div>
      )}
    </form>
  );
}

/** Une partie du formulaire, dans sa carte. */
function Part({ icon, tone, title, children }: { icon: ReactNode; tone: Tone; title: string; children: ReactNode }) {
  return (
    <Card className="px-5 py-5 sm:px-6">
      <FieldSet className="gap-4">
        <FieldLegend className="title mb-4 flex items-center gap-3 data-[variant=legend]:text-lg">
          <IconTile tone={tone}>{icon}</IconTile>
          {title}
        </FieldLegend>
        {children}
      </FieldSet>
    </Card>
  );
}

/** Une position changée compte pour ses deux coordonnées. */
function changedNames(before: PlaceFields, after: PlaceFields) {
  return changedFields(before, after).flatMap((name) =>
    name === 'latitude' ? (['latitude', 'longitude'] as const) : [name],
  );
}
