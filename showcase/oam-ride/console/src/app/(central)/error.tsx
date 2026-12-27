'use client';

import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import { Failure } from '@/components/failure';

export default function CentralError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  return (
    <Failure
      reset={() =>
        startTransition(() => {
          router.refresh();
          reset();
        })
      }
    />
  );
}
