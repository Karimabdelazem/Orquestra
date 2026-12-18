'use client';
import type { ReactNode } from 'react';
import { Footer, PublicNav } from '@/components/public-nav';
import { useLocale } from '@/lib/locale';
import './exhibitions.css';

/** Public layout used by the exhibition pages: shared nav + footer around server-rendered content. */
export function PublicShell({ eyebrow, title, intro, children }: { eyebrow?: string; title?: string; intro?: string; children: ReactNode }) {
  const { t } = useLocale();
  return (
    <>
      <PublicNav />
      <main className="wrap section-space ex-page" id="main-content">
        {title && (
          <header>
            {eyebrow && <div className="eyebrow">{t(eyebrow)}</div>}
            <h1 className="display-heading">{t(title)}</h1>
            {intro && <p className="muted">{t(intro)}</p>}
          </header>
        )}
        {children}
      </main>
      <Footer />
    </>
  );
}
