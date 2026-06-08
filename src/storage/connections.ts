import { z } from 'zod';
import { EMAIL_PROVIDERS, type EmailProviderId } from '../domain/auth/providers';
import { defaultStore, type KeyValueStore } from './settings';

const providerIdSchema = z.enum(
  Object.keys(EMAIL_PROVIDERS) as [EmailProviderId, ...EmailProviderId[]],
);

export const connectionSchema = z.object({
  provider: providerIdSchema,
  email: z.string(),
  connectedAt: z.string(),
  scopes: z.array(z.string()),
});
export type EmailConnection = z.infer<typeof connectionSchema>;

const connectionsSchema = z.array(connectionSchema);
const STORAGE_KEY = 'wdmsg:connections';

export async function loadConnections(
  store: KeyValueStore = defaultStore(),
): Promise<EmailConnection[]> {
  const raw = await store.get(STORAGE_KEY);
  const parsed = connectionsSchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

/** Adds or replaces the connection for a provider (one account per provider). */
export async function saveConnection(
  conn: EmailConnection,
  store: KeyValueStore = defaultStore(),
): Promise<EmailConnection[]> {
  const validated = connectionSchema.parse(conn);
  const current = await loadConnections(store);
  const next = [...current.filter((c) => c.provider !== validated.provider), validated];
  await store.set(STORAGE_KEY, next);
  return next;
}

export async function removeConnection(
  provider: EmailProviderId,
  store: KeyValueStore = defaultStore(),
): Promise<EmailConnection[]> {
  const current = await loadConnections(store);
  const next = current.filter((c) => c.provider !== provider);
  await store.set(STORAGE_KEY, next);
  return next;
}
