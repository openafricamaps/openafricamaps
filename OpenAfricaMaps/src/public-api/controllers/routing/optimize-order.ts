import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type { OptimizeRequest } from '../../routing/routing-operations.types';
import { precedence, tourEnds } from '../../routing/tour-order';

/** `before` of a request: `[[1, 2]]` in a body, `1,2;3,4` in an address. */
export function parseBefore(
  raw: unknown,
  count: number,
): Array<[number, number]> | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const pairs: unknown =
    typeof raw === 'string'
      ? raw.split(';').map((pair) => pair.split(',').map(toIndex))
      : raw;
  if (!Array.isArray(pairs)) {
    throw refused(
      '`before` is a list of pairs of indices of `waypoints`: [[1, 2]] puts waypoint 1 before waypoint 2.',
    );
  }

  return pairs.map((pair: unknown, index) => {
    const isPair =
      Array.isArray(pair) &&
      pair.length === 2 &&
      pair.every(
        (point) => Number.isInteger(point) && point >= 0 && point < count,
      );
    if (!isPair) {
      throw refused(
        `\`before[${index}]\` must hold two indices of \`waypoints\`, from 0 to ${count - 1}.`,
      );
    }
    return pair as [number, number];
  });
}

/** Refuses an order that no tour can follow, and says why. */
export function checkBefore(request: OptimizeRequest): void {
  const { before = [], waypoints, source } = request;
  const { start, end } = tourEnds(request);
  for (const [first, then] of before) {
    if (then === start) {
      throw refused(
        `Waypoint ${first} cannot come before waypoint ${then}, which starts the tour.${
          source === 'first'
            ? ''
            : ' A round trip starts at the first waypoint: send `roundtrip: false` to start elsewhere.'
        }`,
      );
    }
    if (first === end) {
      throw refused(
        `Waypoint ${first} cannot come before waypoint ${then}: \`destination: last\` makes it the last stop.`,
      );
    }
  }
  const looped = precedence(waypoints.length, before).findIndex(
    (row, point) => row[point],
  );
  if (looped !== -1) {
    throw refused(
      `\`before\` contradicts itself: waypoint ${looped} would have to come before itself.`,
    );
  }
}

/** An empty text is not the index 0. */
function toIndex(text: string): number {
  return text.trim() === '' ? NaN : Number(text);
}

function refused(message: string): PublicApiError {
  return PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    message,
    'before',
  );
}
