import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const shareImageSize = { width: 1200, height: 630 };

const font = (file: string) => readFile(join(process.cwd(), 'src/assets', file));

/** L'image montrée quand on partage un lien, dans les couleurs claires du guide. */
export async function shareImage({ title, detail }: { title: string; detail: string }) {
  const atkinson = await font('atkinson-500.ttf');
  const size = title.length > 60 ? 52 : title.length > 34 ? 64 : 80;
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
          background: '#f1f5fc',
          color: '#1c2740',
          fontFamily: 'Atkinson',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 36 }}>
          <svg width="64" height="64" viewBox="-4 -4 40 40" style={{ background: '#2d5cb4', borderRadius: 14 }}>
            {[6, 16, 26].flatMap((y) =>
              [6, 16, 26].map((x) => {
                const middle = x === 16 && y === 16;
                return <circle key={`${x}${y}`} cx={x} cy={y} r={middle ? 5.6 : 2.5} fill={middle ? '#f2bd3c' : '#ffffff'} />;
              }),
            )}
          </svg>
          OAM-Places
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: size, lineHeight: 1.15, letterSpacing: '-0.015em' }}>{title}</div>
          <div style={{ fontSize: 34, marginTop: 24, color: '#58667f' }}>{detail}</div>
        </div>
      </div>
    ),
    {
      ...shareImageSize,
      fonts: [{ name: 'Atkinson', data: atkinson, weight: 500 }],
    },
  );
}
