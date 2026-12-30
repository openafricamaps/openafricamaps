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
import { tr } from '../../lib/i18n';
import { screenLabel } from '../../lib/labels';

const TABS: Array<{ id: string; label: string; screen: ComponentType }> = [
  { id: 'resume', label: screenLabel('admin/resume'), screen: Summary }, { id: 'pays', label: screenLabel('admin/pays'), screen: Countries },
  { id: 'travaux', label: screenLabel('admin/travaux'), screen: Jobs }, { id: 'lieux', label: screenLabel('admin/lieux'), screen: OwnPlaces },
  { id: 'cles', label: screenLabel('admin/cles'), screen: Keys }, { id: 'vitesses', label: screenLabel('admin/vitesses'), screen: Traffic },
  { id: 'fonctions', label: screenLabel('admin/fonctions'), screen: Functions }, { id: 'reglages', label: screenLabel('admin/reglages'), screen: ServiceSettings },
];

export function Admin() {
  const code = adminCode.use();
  const { parts } = useRoute();
  if (!code) return <SignIn />;
  const tab = TABS.find((item) => item.id === parts[1]) ?? TABS[0];
  const Screen = tab.screen;
  return (
    <Page title="Administration" actions={<IconButton label={tr('Leave the administration', 'Quitter l\'administration')} onClick={() => setAdminCode('')}><LogOut size={20} /></IconButton>}>
      <Tabs label={tr('Part of the administration', 'Partie de l\'administration')} value={tab.id} options={TABS} onChange={(id) => go(`/admin/${id}`)} />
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
      <p>{tr('This part changes the data of the service. It asks for the', 'Cette partie change les données du service. Elle demande le code')} <code>OAM_ADMIN_TOKEN</code>{tr(' code, written in the', ', écrit dans le fichier')} <code>.env</code> {tr('file of OpenAfricaMaps.', 'd\'OpenAfricaMaps.')}</p>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void enter(); }}>
        <Field label={tr('Administration code', 'Code d\'administration')} hint={tr('It is forgotten as soon as you close the tab.', 'Il est oublié dès que vous fermez l\'onglet.')}>
          <input type="password" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </Field>
        {error && <Failure text={error} />}
        <Button look="main" type="submit" busy={busy} disabled={!typed.trim()}>{tr('Enter', 'Entrer')}</Button>
      </form>
    </Page>
  );
}

async function check(code: string): Promise<void> {
  const response = await fetch('/oam-server/v1/admin/geo/jobs/active', { headers: { Authorization: `Bearer ${code}` } }).catch(() => null);
  if (!response || response.status >= 500) {
    throw new Error(tr('The service does not answer, or its administration is disabled: check that it is started and that OAM_ADMIN_TOKEN is filled in.', 'Le service ne répond pas, ou son administration est désactivée : vérifiez qu\'il est démarré et que OAM_ADMIN_TOKEN est rempli.'));
  }
  if (!response.ok) throw new Error(tr('This administration code is not the right one.', 'Ce code d\'administration n\'est pas le bon.'));
  setAdminCode(code);
}
