import { api, roomHref } from './api.ts';
import { useAction } from './hooks.ts';
import { go } from './router.tsx';

/** Opens a fresh demo building. */
export const useDemo = () => useAction(async () => go(roomHref(await api.demo())));
