import { ImageResponse } from 'next/og';

export function generateImageMetadata() {
  return [
    { contentType: 'image/png', size: { width: 192, height: 192 }, id: '192' },
    { contentType: 'image/png', size: { width: 512, height: 512 }, id: '512' },
  ];
}

export default function Icon({ id }: { id: string }) {
  const size = id === '512' ? 512 : 192;
  const fontSize = id === '512' ? 280 : 96;
  const radius = id === '512' ? 96 : 32;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#1f6a5a',
        color: '#ffffff',
        fontSize,
        fontWeight: 700,
        borderRadius: radius,
      }}
    >
      S
    </div>,
    { width: size, height: size },
  );
}
