'use client';

import { Check, ExternalLink } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { sendEdit, sendNewPlace } from '@/app/actions/contributions';
import { Switch } from '@/components/keyframery/switch';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/button-styles';
import { CATEGORIES, CATEGORY_SLUGS, categoryName } from '@/domain/categories';
import { FIELD_NAMES, changedFields, type PlaceFields } from '@/domain/contribution';
import { parseHours, writeHours, type Week } from '@/domain/opening-hours';
import { placePath, type Place, type Position } from '@/domain/place';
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
      <div className="rise">
        <span className="grid size-12 place-items-center rounded-md bg-millet text-millet-ink">
          <Check aria-hidden className="size-6" />
        </span>
        <h2 ref={top} tabIndex={-1} className="title mt-5 text-3xl outline-none">
          Merci, c’est envoyé
        </h2>
        <p className="mt-3 max-w-[52ch] text-lg text-muted-foreground">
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
      className="space-y-12"
      aria-label={editing ? 'Correction de la fiche' : 'Nouveau lieu'}
    >
      <fieldset>
        <legend className="title text-2xl">{editing ? 'Sa place sur la carte' : 'Où est-ce ?'}</legend>
        <div className="mt-4">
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
          className="mt-6"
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
      </fieldset>

      <fieldset>
        <legend className="title text-2xl">Le lieu</legend>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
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
      </fieldset>

      <fieldset>
        <legend className="title text-2xl">Horaires</legend>
        <label className="mt-3 flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold">
          <Switch
            checked={draft.week !== null}
            onCheckedChange={(known) =>
              set({ week: known ? (parseHours(oldHours) ?? CLOSED_WEEK.map(() => [{ start: 480, end: 1080 }])) : null })
            }
          />
          Je connais les horaires
        </label>
        {unreadableHours && !draft.week && (
          <p className="mt-2 text-[0.9375rem] text-muted-foreground">Aujourd’hui sur la fiche : {oldHours}</p>
        )}
        {errors.openingHours && (
          <p role="alert" className="mt-2 font-semibold text-destructive">
            {errors.openingHours}
          </p>
        )}
        {draft.week && (
          <div className="rise mt-3">
            <HoursEditor week={draft.week} onChange={(week) => set({ week })} />
          </div>
        )}
      </fieldset>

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

      {twins && (
        <section aria-labelledby="titre-doublons" className="rise rounded-md bg-millet-wash px-5 py-5">
          <h2 id="titre-doublons" ref={twinsTitle} tabIndex={-1} className="title text-2xl outline-none">
            Est-ce l’un de ces lieux ?
          </h2>
          <ul className="mt-3">
            {twins.map((place) => (
              <li key={place.id}>
                <a
                  href={placePath(place)}
                  target="_blank"
                  rel="noopener"
                  className="group flex min-h-12 items-center gap-3 border-b border-foreground/15 py-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold group-hover:underline">{place.name}</span>
                    <span className="text-[0.9375rem]">
                      {categoryName(place.category)}
                      {place.distanceMeters !== null && `, à ${formatDistance(place.distanceMeters)} de votre point`}
                    </span>
                  </span>
                  <ExternalLink aria-hidden className="size-4 shrink-0" />
                  <span className="sr-only">(nouvel onglet)</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 max-w-[52ch] text-[0.9375rem]">
            Si oui, ouvrez sa fiche et corrigez-la. Sinon, envoyez le vôtre.
          </p>
          <Button className="mt-4" onClick={() => send(true)}>
            Non, c’est un autre lieu
          </Button>
        </section>
      )}

      {!twins && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t pt-6">
          <Button type="submit" disabled={!!editing && changed.length === 0} onClick={() => send()}>
            {editing ? 'Envoyer la correction' : 'Envoyer le lieu'}
          </Button>
          {editing && (
            <p className="text-[0.9375rem] text-muted-foreground" role="status">
              {changed.length === 0
                ? 'Rien n’a changé pour l’instant.'
                : `Change : ${[...new Set(changed.map((name) => FIELD_NAMES[name]))].join(', ').toLowerCase()}`}
            </p>
          )}
          {problem && (
            <p role="alert" className="w-full font-semibold text-destructive">
              {problem.message}
            </p>
          )}
        </div>
      )}
    </form>
  );
}

/** Une position changée compte pour ses deux coordonnées. */
function changedNames(before: PlaceFields, after: PlaceFields) {
  return changedFields(before, after).flatMap((name) =>
    name === 'latitude' ? (['latitude', 'longitude'] as const) : [name],
  );
}
