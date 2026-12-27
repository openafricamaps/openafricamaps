import type { Metadata } from 'next';
import { AuthPage } from '@/components/site/auth-page';

export const metadata: Metadata = { title: 'Se connecter', robots: { index: false } };

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <AuthPage mode="sign-in" searchParams={searchParams} />;
}
