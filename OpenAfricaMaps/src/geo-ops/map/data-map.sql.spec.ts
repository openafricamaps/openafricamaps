import {
  areasTile,
  outsideTile,
  placePoints,
  pointsTile,
} from './data-map.sql';

describe('map of the administration', () => {
  it('never writes what is typed in the query itself', () => {
    const typed = "x'); DROP TABLE places; --";
    for (const { sql, values } of [
      pointsTile(placePoints({ q: typed, category: typed }), 14, 1, 1),
      areasTile({ q: typed }, 6, 1, 1),
      outsideTile({ country: typed }, 6, 1, 1),
    ]) {
      expect(sql).not.toContain('DROP');
      expect(JSON.stringify(values)).toMatch(/drop table places/i);
    }
  });
});
