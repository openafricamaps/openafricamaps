'use client';

import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import { Failure } from '@/components/failure';

export default function PageError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  return (
    <Failure
      retry={() =>
        startTransition(() => {
          router.refresh();
          reset();
        })
      }
    />
  );
}
