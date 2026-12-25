import { useRef } from 'react';
import { FileUp } from 'lucide-react';
import { Button } from './ui';

export function FileButton({ label, accept, onText }: { label: string; accept: string; onText: (text: string, name: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button onClick={() => input.current?.click()}>
        <FileUp size={18} aria-hidden /> {label}
      </Button>
      <input
        ref={input} type="file" accept={accept} hidden aria-label={label}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = '';
          if (file) void file.text().then((text) => onText(text, file.name));
        }}
      />
    </>
  );
}
