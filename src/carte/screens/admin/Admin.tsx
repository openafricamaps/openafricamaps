import { useState, type ComponentType } from 'react';
import { LogOut } from 'lucide-react';
import { Button, Failure, Field, IconButton, Page, Tabs } from '../../components/ui';
import { errorText } from '../../lib/oam';
import { go, useRoute } from '../../lib/route';
import { adminCode, setAdminCode } from '../../lib/server';
import { Countries } from './Countries';
import { Functions } from './Functions';
import { Jobs } from './Jobs';
import { Keys } from './Keys';
import { OwnPlaces } from './OwnPlaces';
import { ServiceSettings } from './ServiceSettings';
import { Summary } from './Summary';
import { Traffic } from './Traffic';

const TABS: Array<{ id: string; label: string; screen: ComponentType }> = [
  { id: 'resume', label: 'Résumé', screen: Summary }, { id: 'pays', label: 'Pays', screen: Countries },
  { id: 'travaux', label: 'Travaux', screen: Jobs }, { id: 'lieux', label: 'Mes lieux', screen: OwnPlaces },
  { id: 'cles', label: 'Clés', screen: Keys }, { id: 'vitesses', label: 'Vitesses', screen: Traffic },
  { id: 'fonctions', label: 'Fonctions', screen: Functions }, { id: 'reglages', label: 'Réglages', screen: ServiceSettings },
];

export function Admin() {
  const code = adminCode.use();
  const { parts } = useRoute();
  if (!code) return <SignIn />;
  const tab = TABS.find((item) => item.id === parts[1]) ?? TABS[0];
  const Screen = tab.screen;
  return (
    <Page title="Administration" actions={<IconButton label="Quitter l'administration" onClick={() => setAdminCode('')}><LogOut size={20} /></IconButton>}>
      <Tabs label="Partie de l'administration" value={tab.id} options={TABS} onChange={(id) => go(`/admin/${id}`)} />
      <Screen key={tab.id} />
    </Page>
  );
}

function SignIn() {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enter = async () => {
    setBusy(true);
    setError(null);
    try {
      await check(typed.trim());
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  return (
    <Page title="Administration">
      <p>Cette partie change les données du service. Elle demande le code <code>OAM_ADMIN_TOKEN</code>, écrit dans le fichier <code>.env</code> d'OpenAfricaMaps.</p>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void enter(); }}>
        <Field label="Code d'administration" hint="Il est oublié dès que vous fermez l'onglet.">
          <input type="password" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </Field>
        {error && <Failure text={error} />}
        <Button look="main" type="submit" busy={busy} disabled={!typed.trim()}>Entrer</Button>
      </form>
    </Page>
  );
}

async function check(code: string): Promise<void> {
  const response = await fetch('/oam-server/v1/admin/geo/jobs/active', { headers: { Authorization: `Bearer ${code}` } }).catch(() => null);
  if (!response || response.status >= 500) {
    throw new Error("Le service ne répond pas, ou son administration est désactivée : vérifiez qu'il est démarré et que OAM_ADMIN_TOKEN est rempli.");
  }
  if (!response.ok) throw new Error("Ce code d'administration n'est pas le bon.");
  setAdminCode(code);
}
