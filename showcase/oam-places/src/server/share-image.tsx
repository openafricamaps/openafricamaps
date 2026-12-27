import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const shareImageSize = { width: 1200, height: 630 };

const font = (file: string) => readFile(join(process.cwd(), 'src/assets', file));

/** L'image montrée quand on partage un lien : la couverture du guide. */
export async function shareImage({ title, detail }: { title: string; detail: string }) {
  const [ojuju, atkinson] = await Promise.all([font('ojuju-750.ttf'), font('atkinson-500.ttf')]);
  const size = title.length > 60 ? 64 : title.length > 34 ? 84 : 112;
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background: '#1b2f5c',
          color: '#dfe6f5',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, fontFamily: 'Ojuju', fontSize: 40 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            {[6, 16, 26].flatMap((y) =>
              [6, 16, 26].map((x) => {
                const middle = x === 16 && y === 16;
                return <circle key={`${x}${y}`} cx={x} cy={y} r={middle ? 5.6 : 2.5} fill={middle ? '#f2bd3c' : '#dfe6f5'} />;
              }),
            )}
          </svg>
          OAM-Places
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontFamily: 'Ojuju', fontSize: size, lineHeight: 1.02, color: '#f2bd3c' }}>{title}</div>
          <div style={{ fontFamily: 'Atkinson', fontSize: 38, marginTop: 28 }}>{detail}</div>
        </div>
      </div>
    ),
    {
      ...shareImageSize,
      fonts: [
        { name: 'Ojuju', data: ojuju, weight: 700 },
        { name: 'Atkinson', data: atkinson, weight: 500 },
      ],
    },
  );
}
