'use client';
import { createContext, useContext, useEffect, useReducer, useState, type ReactNode } from 'react';
import { EXTRACTED_SKILLS, type Status } from './data';

/**
 * One shared state across the three roles, so a step taken as reviewer shows up for the employer
 * and the seeker (the journeys connect as in doc 08). Kept in sessionStorage; nothing is sent anywhere.
 */
export interface Decision {
  action: 'approve' | 'remove';
  reason: string;
}

export interface ProtoState {
  consents: Record<string, boolean>;
  cvStage: 'idle' | 'uploading' | 'scanning' | 'parsing' | 'extracting' | 'done';
  skills: string[];
  skillsConfirmed: boolean;
  establishment: 'none' | 'pending' | 'active';
  vacancy: 'draft' | 'extracted' | 'confirmed' | 'published';
  order: string[];
  decisions: Record<string, Decision>;
  added: string[];
  published: boolean;
  status: Status;
  slotsOffered: boolean;
  slot: number | null;
  closedReason: string | null;
  seekerJoinConfirmed: boolean;
}

export const INITIAL: ProtoState = {
  consents: {},
  cvStage: 'idle',
  skills: EXTRACTED_SKILLS.map((s) => s.id),
  skillsConfirmed: false,
  establishment: 'none',
  vacancy: 'draft',
  order: ['c1', 'c2', 'c3', 'c4'],
  decisions: {},
  added: [],
  published: false,
  status: 'matched',
  slotsOffered: false,
  slot: null,
  closedReason: null,
  seekerJoinConfirmed: false,
};

export type Action =
  | { type: 'set'; patch: Partial<ProtoState> }
  | { type: 'decide'; id: string; decision: Decision }
  | { type: 'move'; id: string; by: -1 | 1 }
  | { type: 'reset' };

function reducer(s: ProtoState, a: Action): ProtoState {
  switch (a.type) {
    case 'set':
      return { ...s, ...a.patch };
    case 'decide':
      return { ...s, decisions: { ...s.decisions, [a.id]: a.decision } };
    case 'move': {
      const i = s.order.indexOf(a.id);
      const j = i + a.by;
      if (i < 0 || j < 0 || j >= s.order.length) return s;
      const order = [...s.order];
      [order[i], order[j]] = [order[j]!, order[i]!];
      return { ...s, order };
    }
    case 'reset':
      return INITIAL;
  }
}

const KEY = 'makanna-prototype-v1';
const Ctx = createContext<{ s: ProtoState; dispatch: (a: Action) => void } | null>(null);

export function PrototypeStore({ children }: { children: ReactNode }): ReactNode {
  const [s, dispatch] = useReducer(reducer, INITIAL);
  const [loaded, setLoaded] = useState(false);
  // Restore after mount so the server render and the first client render match.
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(KEY);
      if (raw) dispatch({ type: 'set', patch: JSON.parse(raw) as Partial<ProtoState> });
    } catch {
      /* ignore unreadable state */
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) window.sessionStorage.setItem(KEY, JSON.stringify(s));
  }, [s, loaded]);
  return <Ctx.Provider value={{ s, dispatch }}>{children}</Ctx.Provider>;
}

export function useProto(): { s: ProtoState; dispatch: (a: Action) => void } {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProto outside PrototypeStore');
  return v;
}
