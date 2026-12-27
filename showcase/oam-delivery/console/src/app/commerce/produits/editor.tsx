'use client';

import type { Motif, Product } from '@contract';
import { ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { MotifBasin } from '@/components/basin';
import { MotifPicker } from '@/components/motif-picker';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { removePhoto, removeProduct, saveProduct, setPhoto } from '@/server/actions';

export function AddProduct({ sections, motif }: { sections: string[]; motif: Motif }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden />
          Ajouter un produit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="sign text-xl">Nouveau produit</DialogTitle>
          <DialogDescription>La photo s’ajoute ensuite, depuis «&nbsp;Modifier&nbsp;».</DialogDescription>
        </DialogHeader>
        <ProductForm product={null} motif={motif} sections={sections} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function EditProduct({ product, photo, sections }: { product: Product; photo: string | null; sections: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Modifier ${product.name}`}>
          <Pencil aria-hidden />
          Modifier
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="sign text-xl">{product.name}</DialogTitle>
          <DialogDescription className="sr-only">Modifier le produit, sa photo et son prix.</DialogDescription>
        </DialogHeader>
        <Photo product={product} photo={photo} />
        <ProductForm product={product} motif={product.motif} sections={sections} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Photo({ product, photo }: { product: Product; photo: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-5">
      <MotifBasin motif={product.motif} photo={photo} size={112} />
      <div className="grid justify-items-start gap-2">
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Photo du produit"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            if (file.size > 5_000_000) return void toast.error('Cette photo dépasse 5 Mo.');
            start(async () => {
              const form = new FormData();
              form.set('photo', file);
              const outcome = await setPhoto(product.id, form);
              if (outcome.ok) toast.success('Photo enregistrée.');
              else toast.error(outcome.message);
            });
          }}
        />
        <Button variant="outline" disabled={pending} onClick={() => input.current?.click()}>
          <ImagePlus aria-hidden />
          {pending ? 'Envoi…' : photo ? 'Changer la photo' : 'Ajouter une photo'}
        </Button>
        {photo ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const outcome = await removePhoto(product.id);
                if (!outcome.ok) toast.error(outcome.message);
              })
            }
          >
            Remettre le dessin
          </Button>
        ) : (
          <p className="text-muted-foreground text-[13px]">Votre propre photo, 5 Mo au plus. Sans elle, le dessin reste.</p>
        )}
      </div>
    </div>
  );
}

const whole = (value: FormDataEntryValue | null) => Math.round(Number(String(value ?? '').replace(/\s/g, '').replace(',', '.')));

function ProductForm({ product, motif: start, sections, onSaved }: { product: Product | null; motif: Motif; sections: string[]; onSaved: () => void }) {
  const [motif, setMotif] = useState(start);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [pending, run] = useTransition();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(async () => {
      const kilos = Number(String(form.get('weight') ?? '').replace(',', '.'));
      const outcome = await saveProduct(product?.id ?? null, {
        name: String(form.get('name')),
        description: String(form.get('description')).trim() || null,
        price: whole(form.get('price')),
        section: String(form.get('section')),
        weightGrams: Math.round(kilos * 1000),
        available: product?.available ?? true,
        motif,
      });
      if (!outcome.ok) return setError(outcome);
      toast.success(product ? 'Produit enregistré.' : 'Produit ajouté.');
      onSaved();
    });
  };
  const bad = (field: string) => error?.field === field;
  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="name">Nom</Label>
        <Input id="name" name="name" required minLength={2} maxLength={60} defaultValue={product?.name} aria-invalid={bad('name')} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="price">Prix (F CFA)</Label>
          <Input id="price" name="price" required inputMode="numeric" pattern="[0-9 \u00a0\u202f]+" defaultValue={product?.price} aria-invalid={bad('price')} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="weight">Poids emballé (kg)</Label>
          <Input id="weight" name="weight" required inputMode="decimal" pattern="[0-9]+([.,][0-9]+)?" defaultValue={product ? String(product.weightGrams / 1000).replace('.', ',') : ''} aria-describedby="weight-note" aria-invalid={bad('weightGrams')} />
        </div>
      </div>
      <p id="weight-note" className="text-muted-foreground -mt-2 text-[13px]">
        Le poids choisit le véhicule : une moto porte 25 kg, un tricycle 500 kg.
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="section">Rayon</Label>
        <Input id="section" name="section" required minLength={2} maxLength={30} list="sections" defaultValue={product?.section ?? sections[0]} aria-invalid={bad('section')} />
        <datalist id="sections">
          {sections.map((section) => (
            <option key={section} value={section} />
          ))}
        </datalist>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="description">Description (facultative)</Label>
        <Textarea id="description" name="description" maxLength={160} rows={2} defaultValue={product?.description ?? ''} />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-medium">Dessin</legend>
        <MotifPicker value={motif} onChange={setMotif} label="Dessin du produit" />
      </fieldset>
      {error && (
        <p role="alert" className="text-destructive font-semibold">
          {error.message}
        </p>
      )}
      <div className="flex items-center justify-between gap-3">
        {product ? <Remove product={product} onRemoved={onSaved} /> : <span />}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
      </div>
    </form>
  );
}

function Remove({ product, onRemoved }: { product: Product; onRemoved: () => void }) {
  const [pending, start] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="text-destructive">
          <Trash2 aria-hidden />
          Retirer
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="sign">Retirer «&nbsp;{product.name}&nbsp;»&nbsp;?</AlertDialogTitle>
          <AlertDialogDescription>
            Il disparaît de l’étal. Les commandes déjà passées le gardent. Pour une simple rupture, préférez l’interrupteur.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Garder</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={() =>
              start(async () => {
                const outcome = await removeProduct(product.id);
                if (!outcome.ok) return void toast.error(outcome.message);
                onRemoved();
              })
            }
          >
            Retirer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
