'use client';
import NextLink from 'next/link';
import type { LinkComponent } from '@makanna/ui';
import type { Loc } from './data';

export const Link: LinkComponent = ({ href, ...rest }) => <NextLink href={href} {...rest} />;

/** Builds prototype URLs: p('seeker', 'skills') → /ar/prototype/seeker/skills */
export function usePaths(locale: Loc): (...parts: string[]) => string {
  return (...parts) => ['', locale, 'prototype', ...parts].join('/').replace(/\/$/, '');
}
