export interface SpeedSegment { fromOsmNodeId: number; toOsmNodeId: number; speedKmh: number }

/** Reads "from node, to node, km/h" lines; a title line is not counted as an error. */
export function segmentsOf(rows: string[][]): { segments: SpeedSegment[]; skipped: number } {
  const body = rows.length && !/\d/.test(rows[0].join('')) ? rows.slice(1) : rows;
  const segments = body.flatMap((cells) => {
    const [fromOsmNodeId, toOsmNodeId, speedKmh] = cells.slice(0, 3).map((cell) => Number(cell.replace(',', '.')));
    const valid = [fromOsmNodeId, toOsmNodeId].every((node) => Number.isSafeInteger(node) && node > 0) && speedKmh >= 1 && speedKmh <= 150;
    return valid ? [{ fromOsmNodeId, toOsmNodeId, speedKmh }] : [];
  });
  return { segments, skipped: body.length - segments.length };
}
