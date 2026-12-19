import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
/** @Public() – skips the JWT guard (health checks, public catalog pages for SSG/ISR). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
