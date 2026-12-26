import { Component, type ReactNode } from 'react';
import { Button, Notice, Page } from './ui';

/** Keeps the map and the navigation when one screen fails, for example after an update of the site. */
export class ScreenGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Page title="Cet écran ne s'ouvre pas">
        <Notice tone="warn">Le site a peut-être été mis à jour, ou la connexion est coupée.</Notice>
        <Button look="main" onClick={() => window.location.reload()}>Recharger la page</Button>
      </Page>
    );
  }
}
