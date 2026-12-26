import { api, roomHref } from './api.ts';
import { useAction } from './hooks.ts';
import { go } from './router.tsx';

export type DemoKind = 'watch' | 'join';

/** The guest a visitor just joined as, so the room can open on their conversation. */
let joined: { room: string; person: string; token: string } | null = null;
export const guestOf = (room: string | undefined) => (joined && joined.room === room ? joined : null);

/** Starts a fresh building. Only call it from a button that says the message will be sent. */
export const useDemo = () =>
  useAction(async (kind: DemoKind) => {
    const room = await api.demo();
    if (kind === 'join') joined = { room: room.id, ...(await api.join(room, 'Guest')) };
    await api.start(room);
    go(roomHref(room));
  });
