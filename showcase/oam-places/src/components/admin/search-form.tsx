import { Search } from 'lucide-react';
import Form from 'next/form';
import { TextInput } from '@/components/forms/field';
import { Button } from '@/components/ui/button';

/** Une recherche qui passe par l'adresse de la page, avec ou sans JavaScript. */
export function SearchForm({
  action,
  label,
  text,
  keep = {},
}: {
  action: string;
  label: string;
  text?: string;
  keep?: Record<string, string | undefined>;
}) {
  return (
    <Form action={action} role="search" className="flex w-full max-w-sm gap-2">
      {Object.entries(keep).map(([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />)}
      <TextInput key={text} type="search" name="q" aria-label={label} placeholder={label} defaultValue={text} maxLength={80} />
      <Button type="submit" look="outline" size="icon" aria-label="Chercher">
        <Search aria-hidden />
      </Button>
    </Form>
  );
}
