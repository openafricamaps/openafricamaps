import { Prisma } from '@prisma/client';
import {
  boundSearchQuery,
  escapeLikePattern,
} from '../../common/utils/sql-like.util';
import { normalizeQuery, typeQuery } from '../geocoding/local/local-query';

/**
 * "pharmacie hamdallaye": places of that type whose own name, locality or
 * administrative area carries every other word. `null` when the text is not a
 * type followed by something else ("pharmacie", "badala").
 *
 * Trigram similarity alone reads the whole sentence as a name: it returns any
 * pharmacy nearby, or places called "Hamdallaye". Places that literally carry
 * the text in their name or address still match, whatever their type.
 */
export function typedPlaceFilter(text: string | undefined): Prisma.Sql | null {
  const bounded = boundSearchQuery(text ?? '');
  const normalized = normalizeQuery(bounded);
  const type = typeQuery(normalized);
  if (!type || type.rest.length === 0) return null;

  // The longest word is the rarest: it reads the trigram indexes, the others
  // only check the places it leaves.
  const [rarest, ...others] = [...type.rest].sort(
    (a, b) => b.length - a.length,
  );
  const literal = contains(bounded.toLowerCase());
  const conditions = [
    ofType(type.categories, type.word),
    ...others.map((word) => carriedBy(anywhere, word)),
    ...loneLetters(normalized).map((letter) => carriedBy(asWord, letter)),
  ];

  return Prisma.sql`AND p.id IN (
    SELECT m.id FROM places m
     WHERE m."nameNormalized" LIKE lower(immutable_unaccent(${literal}))
        OR lower(immutable_unaccent(m.address)) LIKE lower(immutable_unaccent(${literal}))
    UNION
    SELECT m.id
      FROM (
        SELECT id FROM places WHERE "nameNormalized" LIKE ${contains(rarest)}
        UNION
        SELECT q.id FROM localities l JOIN places q ON q."localityId" = l.id
         WHERE l."nameNormalized" LIKE ${contains(rarest)}
        UNION
        SELECT q.id FROM admin_area a JOIN places q ON q."adminAreaId" = a.id
         WHERE a."nameNormalized" LIKE ${contains(rarest)}
      ) named
      JOIN places m ON m.id = named.id
      LEFT JOIN localities l ON l.id = m."localityId"
      LEFT JOIN admin_area a ON a.id = m."adminAreaId"
     WHERE ${Prisma.join(conditions, ' AND ')}
  )`;
}

/**
 * The OSM tag decides. Custom and Overture places have none, so for them the
 * word in the name does.
 */
function ofType(categories: string[], word: string): Prisma.Sql {
  const singular = word.replace(/s$/, '');
  const words = [`% ${singular} %`, `% ${singular}s %`];
  const tagged = Prisma.sql`split_part(m."osmKey", '=', 2) = ANY(${categories})`;
  const religion = RELIGION_OF[singular];
  return Prisma.sql`(
    ${religion ? Prisma.sql`(${tagged} AND coalesce(m.tags->>'religion', ${religion}) = ${religion})` : tagged}
    OR (coalesce(m."osmKey", 'custom=') ~ '^(custom|overture)='
        AND ' ' || m."nameNormalized" || ' ' LIKE ANY(${words}))
  )`;
}

/** OSM tags mosques and churches alike as `place_of_worship`. */
const RELIGION_OF: Record<string, string | undefined> = {
  mosquee: 'muslim',
  mosque: 'muslim',
  mesquita: 'muslim',
  msikiti: 'muslim',
  مسجد: 'muslim',
  جامع: 'muslim',
  eglise: 'christian',
  church: 'christian',
  igreja: 'christian',
  kanisa: 'christian',
  كنيسه: 'christian',
};

/**
 * The "g" of "point g", which `queryTokens` drops. Articles and elisions
 * ("l'amitié", "de l amitie") are not part of the name.
 */
function loneLetters(normalized: string): string[] {
  const letters = normalized.match(
    /(?<![\p{L}\p{N}'])[b-z](?![\p{L}\p{N}'])/gu,
  );
  return (letters ?? []).filter((letter) => !'deloy'.includes(letter));
}

function carriedBy(
  test: (column: Prisma.Sql, word: string) => Prisma.Sql,
  word: string,
): Prisma.Sql {
  return Prisma.sql`(${test(Prisma.sql`m."nameNormalized"`, word)}
    OR ${test(Prisma.sql`l."nameNormalized"`, word)}
    OR ${test(Prisma.sql`a."nameNormalized"`, word)})`;
}

function anywhere(column: Prisma.Sql, word: string): Prisma.Sql {
  return Prisma.sql`${column} LIKE ${contains(word)}`;
}

function asWord(column: Prisma.Sql, word: string): Prisma.Sql {
  return Prisma.sql`' ' || ${column} || ' ' LIKE ${contains(` ${word} `)}`;
}

function contains(word: string): string {
  return `%${escapeLikePattern(word)}%`;
}
