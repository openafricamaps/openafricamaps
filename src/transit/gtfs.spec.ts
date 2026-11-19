import { parseGtfsArchive, parseGtfsTimeSeconds } from './gtfs.parser';
import { planTransitItineraries, type StopTimeNode } from './transit.service';

/** Builds an uncompressed (method 0) ZIP archive from name->content entries. */
function buildStoredZip(files: Record<string, string>): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.from(content, 'utf8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version
    localHeader.writeUInt16LE(0, 8); // stored (no compression)
    localHeader.writeUInt32LE(dataBuf.length, 18); // compressed size
    localHeader.writeUInt32LE(dataBuf.length, 22); // uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, 26);

    localChunks.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 10); // stored
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += 30 + nameBuf.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  const count = Object.keys(files).length;
  eocd.writeUInt16LE(count, 8);
  eocd.writeUInt16LE(count, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

describe('GTFS parser & transit planner', () => {
  it('parses GTFS ZIP feeds including quoted CSV names and 24h+ service times', () => {
    const zip = buildStoredZip({
      'agency.txt': 'agency_id,agency_name\nDAK,"Dakar Dem Dikk"\n',
      'stops.txt':
        'stop_id,stop_name,stop_lat,stop_lon\nS1,"Petersen, Gare",14.671,-17.442\nS2,Plateau,14.666,-17.435\n',
      'routes.txt':
        'route_id,route_short_name,route_long_name,route_type\nR1,10,"Petersen - Plateau",3\n',
      'trips.txt':
        'route_id,service_id,trip_id,trip_headsign\nR1,WK,T1,Plateau\n',
      'stop_times.txt':
        'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nT1,08:00:00,08:02:00,S1,1\nT1,25:15:00,25:15:00,S2,2\n',
    });

    const parsed = parseGtfsArchive(zip);
    expect(parsed.agencyName).toBe('Dakar Dem Dikk');
    expect(parsed.stops).toHaveLength(2);
    expect(parsed.stops[0].name).toBe('Petersen, Gare');
    expect(parsed.routes[0].shortName).toBe('10');
    expect(parsed.stopTimes[1].arrivalSeconds).toBe(25 * 3600 + 15 * 60);
    expect(parseGtfsTimeSeconds('25:15:00')).toBe(90900);
  });

  it('plans both direct and 1-transfer itineraries sorted by total duration', () => {
    const baseNode = (
      tripId: string,
      routeId: string,
      shortName: string,
      stopId: string,
      stopName: string,
      lat: number,
      lng: number,
      seq: number,
      timeSec: number,
    ): StopTimeNode => ({
      tripId,
      stopId,
      stopName,
      stopLat: lat,
      stopLng: lng,
      stopSequence: seq,
      arrivalSeconds: timeSec,
      departureSeconds: timeSec,
      routeId,
      routeShortName: shortName,
      routeLongName: `Line ${shortName}`,
      routeType: 3,
      routeColor: '0B6E4F',
      headsign: stopName,
    });

    const stopTimes: StopTimeNode[] = [
      // Direct route R1: A -> C takes 40 min
      baseNode('T1', 'R1', '1', 'A', 'Gare A', 12.64, -8.0, 1, 8 * 3600 + 600),
      baseNode(
        'T1',
        'R1',
        '1',
        'C',
        'Market C',
        12.66,
        -7.98,
        2,
        8 * 3600 + 3000,
      ),
      // Express 1-transfer: R2 (A -> B in 8 min), transfer at B (4 min), R3 (B -> C in 10 min) => ~22 min total!
      baseNode('T2', 'R2', '2', 'A', 'Gare A', 12.64, -8.0, 1, 8 * 3600 + 300),
      baseNode('T2', 'R2', '2', 'B', 'Hub B', 12.65, -7.99, 2, 8 * 3600 + 780),
      baseNode('T3', 'R3', '3', 'B', 'Hub B', 12.65, -7.99, 1, 8 * 3600 + 1020),
      baseNode(
        'T3',
        'R3',
        '3',
        'C',
        'Market C',
        12.66,
        -7.98,
        2,
        8 * 3600 + 1620,
      ),
    ];

    const plans = planTransitItineraries({
      from: { latitude: 12.64, longitude: -8.0 },
      to: { latitude: 12.66, longitude: -7.98 },
      departAfterSeconds: 8 * 3600,
      boardStops: [
        {
          id: 'A',
          name: 'Gare A',
          latitude: 12.64,
          longitude: -8.0,
          distanceMeters: 50,
        },
      ],
      alightStops: [
        {
          id: 'C',
          name: 'Market C',
          latitude: 12.66,
          longitude: -7.98,
          distanceMeters: 50,
        },
      ],
      stopTimes,
      limit: 5,
    });

    expect(plans).toHaveLength(2);
    expect(plans[0].transfers).toBe(1);
    expect(plans[0].legs.filter((l) => l.kind === 'transit')).toHaveLength(2);
    expect(plans[1].transfers).toBe(0);
    expect(plans[1].legs.filter((l) => l.kind === 'transit')).toHaveLength(1);
  });
});
