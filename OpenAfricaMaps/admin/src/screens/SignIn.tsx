import { useState } from 'react';
import { Logo } from '@/components/Logo';
import { PasswordInput, PasswordInputCapsLock, PasswordInputControl, PasswordInputToggle } from '@/components/keyframery/password-input';
import { Failure, Labeled, SubmitButton } from '@/components/ui';
import { errorText, signIn } from '@/lib/http';
import { tr } from '@/lib/i18n';

export function SignIn() {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const enter = async () => {
    setError(null);
    try {
      await signIn(code.trim());
    } catch (failure) {
      setError(errorText(failure));
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex items-center gap-3">
          <Logo className="size-10" />
          <div>
            <h1 className="text-[18px] leading-6 font-semibold tracking-tight">Administration</h1>
            <p className="text-[13px] leading-5 text-muted-foreground">OpenAfricaMaps, {location.host}</p>
          </div>
        </div>
        <form className="grid gap-5 rounded-[16px] bg-card p-5 shadow-[0_0_0_1px_var(--border),0_12px_32px_-16px_rgb(0_0_0/0.14)]">
          <Labeled
            label={tr('Administration code', "Code d'administration")}
            hint={
              <>
                {tr('It is the value of', "C'est la valeur de")} <code className="font-mono">OAM_ADMIN_TOKEN</code>{' '}
                {tr('in the .env file of the service. It is forgotten when you close this tab.', "dans le fichier .env du service. Il est oublié quand vous fermez cet onglet.")}
              </>
            }
          >
            {(control) => (
              <PasswordInput value={code} onValueChange={(value) => setCode(value)} autoComplete="off" required>
                <PasswordInputControl {...control} autoFocus />
                <PasswordInputCapsLock />
                <PasswordInputToggle aria-label={tr('Show the code', 'Montrer le code')} />
              </PasswordInput>
            )}
          </Labeled>
          {error && <Failure text={error} />}
          <SubmitButton size="lg" onSend={enter} disabled={!code.trim()}>
            {tr('Enter', 'Entrer')}
          </SubmitButton>
        </form>
      </div>
    </main>
  );
}
