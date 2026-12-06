import { Link } from 'react-router';
import { Compass } from 'lucide-react';
import { Card } from '@/components/ui/Card';

export function NotFoundPage() {
  return (
    <Card className="mx-auto mt-10 max-w-xl p-10 text-center">
      <Compass className="mx-auto size-10 text-muted" strokeWidth={1.6} aria-hidden />
      <h1 className="mt-4 text-3xl">Page introuvable</h1>
      <p className="mt-2 text-muted">Cette adresse ne correspond à aucun écran du logiciel.</p>
      <Link
        to="/"
        className="mt-6 inline-flex h-11 items-center rounded-lg bg-brand px-4 font-medium text-brand-ink"
      >
        Revenir au contrôle du jour
      </Link>
    </Card>
  );
}
