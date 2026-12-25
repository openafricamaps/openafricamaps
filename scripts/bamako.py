"""
Writes the streets, buildings and route of the home page scene.

    osmium extract -b -8.075,12.565,-7.925,12.705 mali-latest.osm.pbf -o b.pbf
    osmium export b.pbf -f geojsonseq -o b.geojsonseq
    python scripts/bamako.py b.geojsonseq http://localhost:3005

The first argument is that file, the second a running OpenAfricaMaps service.
Data: OpenStreetMap contributors, ODbL.
"""
import json
import math
import sys
import urllib.parse
import urllib.request

SOURCE, SERVICE = sys.argv[1], sys.argv[2].rstrip('/')
CLIENT = (12.64814, -7.95334)  # A street without a name, behind the market of Bougouba.
SHOP = (12.6392, -8.0028)
BOX = (-7600, -4600, 3400, 3600)  # Metres around the client: west, south, east, north.
WIDTHS = {'motorway': 0, 'trunk': 0, 'primary': 0, 'secondary': 1, 'tertiary': 1, 'unclassified': 2, 'residential': 2, 'living_street': 2}


def metres(point):
    return ((point[0] - CLIENT[1]) * 111320 * math.cos(math.radians(CLIENT[0])), (point[1] - CLIENT[0]) * 110600)


def simplify(points, tolerance):
    if len(points) < 3:
        return points
    (ax, ay), (bx, by) = points[0], points[-1]
    length = math.hypot(bx - ax, by - ay)
    far, index = 0, 0
    for i, (x, y) in enumerate(points[1:-1], 1):
        away = abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length if length else math.hypot(x - ax, y - ay)
        if away > far:
            far, index = away, i
    if far <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[: index + 1], tolerance)[:-1] + simplify(points[index:], tolerance)


def inside(points):
    return any(BOX[0] < x < BOX[2] and BOX[1] < y < BOX[3] for x, y in points)


def flat(points, tolerance=2):
    """The first point, then the steps from one point to the next, in whole metres."""
    whole = [(round(x), round(y)) for x, y in simplify(points, tolerance)]
    out = list(whole[0])
    for (ax, ay), (bx, by) in zip(whole, whole[1:]):
        out += [bx - ax, by - ay]
    return out


def box_of(ring):
    """The rectangle along the longest wall: centre, width, depth, angle."""
    walls = list(zip(ring, ring[1:]))
    (ax, ay), (bx, by) = max(walls, key=lambda wall: math.dist(*wall))
    angle = math.atan2(by - ay, bx - ax)
    cos, sin = math.cos(angle), math.sin(angle)
    u = [x * cos + y * sin for x, y in ring]
    v = [y * cos - x * sin for x, y in ring]
    mu, mv = (min(u) + max(u)) / 2, (min(v) + max(v)) / 2
    return [round(mu * cos - mv * sin), round(mu * sin + mv * cos), round(max(u) - min(u)), round(max(v) - min(v)), round(math.degrees(angle)) % 180]


def ask(path, **query):
    with urllib.request.urlopen(f'{SERVICE}/v1/{path}?{urllib.parse.urlencode(query)}') as answer:
        return json.load(answer)['data']


def route(mode):
    data = ask('routes/directions', **{'from': '%s,%s' % SHOP, 'to': '%s,%s' % CLIENT, 'mode': mode})
    best = data['routes'][0]
    return {'metres': best['distanceMeters'], 'seconds': best['durationSeconds'], 'line': flat([metres(p) for p in best['geometry']['coordinates']], 1)}


# Large, medium and small streets, each as [with a name, without a name].
roads, water, buildings = [[[], []] for _ in range(3)], [], []
total = named = 0
with open(SOURCE, encoding='utf-8') as lines:
    for line in lines:
        line = line.strip('\x1e\n ')
        if not line:
            continue
        item = json.loads(line)
        tags, shape = item['properties'], item['geometry']
        kind = tags.get('highway', '').replace('_link', '')
        if kind in WIDTHS and shape['type'] == 'LineString':
            points = [metres(p) for p in shape['coordinates']]
            length = sum(math.dist(a, b) for a, b in zip(points, points[1:]))
            total += length
            named += length if tags.get('name') else 0
            if inside(points):
                roads[WIDTHS[kind]][0 if tags.get('name') else 1].append(flat(points))
        elif 'Polygon' in shape['type']:
            outers = [shape['coordinates']] if shape['type'] == 'Polygon' else shape['coordinates']
            if tags.get('natural') == 'water':
                for rings in outers:
                    points = [metres(p) for p in rings[0]]
                    if inside(points) and len(simplify(points, 8)) > 4:
                        water.append([flat(points, 8)] + [flat([metres(p) for p in ring], 8) for ring in rings[1:]])
            elif tags.get('building'):
                points = [metres(p) for p in outers[0][0]]
                if math.hypot(*points[0]) < 900:
                    x, y, width, depth, angle = box_of(points)
                    if width > 2 and depth > 2:
                        buildings.append([x, y, width, depth, angle])

# Several places are called Bougouba: keep the one around the client.
outlines = [item['boundary']['coordinates'] for item in ask('regions/localities', country='ML', q='Bougouba', geometry='true', limit=50) if item.get('boundary')]
outlines = [ring[0] if isinstance(ring[0][0], list) and isinstance(ring[0][0][0], list) else ring for ring in (outline[0] for outline in outlines)]
quarter = min(outlines, key=lambda ring: math.hypot(*metres(ring[0])))
landmark = ask('places/geocode/reverse', at='%s,%s' % CLIENT)['landmark']
place = ask('places/' + urllib.parse.quote(landmark['id']))
buildings.sort(key=lambda item: math.hypot(item[0], item[1]))
scene = {
    'roads': roads, 'water': water, 'buildings': [value for item in buildings for value in item],
    'quarter': flat([metres(p) for p in quarter], 4),
    'landmark': [round(value) for value in metres((place['location']['longitude'], place['location']['latitude']))],
    'motorcycle': route('motorcycle'), 'driving': route('driving'),
}
with open('public/donnees/bamako.json', 'w', encoding='utf-8') as out:
    json.dump(scene, out, separators=(',', ':'))


def drawn(steps, box=(480, 230), margin=22):
    """The same trip as a small SVG path."""
    x, y, points = steps[0], steps[1], [(steps[0], steps[1])]
    for i in range(2, len(steps), 2):
        x, y = x + steps[i], y + steps[i + 1]
        points.append((x, y))
    scale = (box[0] - 2 * margin) / 5900
    return 'M' + 'L'.join(f'{box[0] - margin + px * scale:.1f} {box[1] / 2 - 30 - py * scale:.1f}' for px, py in points)


with open('src/accueil/trips.json', 'w', encoding='utf-8') as out:
    json.dump({'motorcycle': drawn(scene['motorcycle']['line']), 'car': drawn(scene['driving']['line'])}, out, indent=2)
print('streets', [[len(part) for part in kind] for kind in roads], 'water', len(water), 'buildings', len(buildings), 'landmark', landmark['name'], scene['landmark'])
print('without a name: %.1f %% of %d km' % (100 - 100 * named / total, total / 1000))
