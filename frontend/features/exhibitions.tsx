'use client';
// Package 5 – Exhibitions (Mazen). Live mode talks to exhibitor-service + recommendation-service;
// without NEXT_PUBLIC_EXHIBITIONS_LIVE=true the original local demo screen is shown unchanged.
import { EXHIBITIONS_LIVE } from '@/lib/exhibitions/config';
import { ExhibitionsDemo } from './exhibitions-demo';
import { ExhibitionsLive } from './exhibitions-live';

export function Exhibitions() {
  return EXHIBITIONS_LIVE ? <ExhibitionsLive /> : <ExhibitionsDemo />;
}
