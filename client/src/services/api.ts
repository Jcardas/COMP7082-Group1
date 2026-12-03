import type {
  DependencyAnalysisResult,
  FriendItem,
  FriendRequest,
  ModComment,
  ModItem,
  Modpack,
  ModpackInvite,
} from '../types/consts';

// Base path for all backend REST API requests (proxied by Vite in development)
const BASE_URL = '/api';

// =============================================================================
// Custom API Error Types
// =============================================================================

/**
 * Thrown when a requested modpack cannot be found on the server (HTTP 404).
 */
export class ModpackNotFoundError extends Error {
  status = 404;
  constructor(id: string) {
    super(`Modpack "${id}" was not found`);
    this.name = 'ModpackNotFoundError';
  }
}

/**
 * Thrown when the current user lacks permission to view or edit a modpack (HTTP 403).
 */
export class ModpackAccessError extends Error {
  status = 403;
  constructor(id: string) {
    super(`You do not have access to modpack "${id}"`);
    this.name = 'ModpackAccessError';
  }
}

// =============================================================================
// Types & Internal Helpers
// =============================================================================

/**
 * Query and filter parameters accepted by the mod search endpoint.
 */
export interface SearchFilterOptions {
  query?: string;
  loader?: string;
  version?: string;
  category?: string;
  source?: 'both' | 'modrinth' | 'curseforge';
  page?: number;
  limit?: number;
}

/**
 * Attempts to extract a human-readable error message from a failed JSON response,
 * falling back to the provided default string if parsing fails.
 */
async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string; message?: string };
    return data.error || data.message || fallback;
  } catch {
    return fallback;
  }
}

// =============================================================================
// System, User & Media Endpoints
// =============================================================================

/**
 * Checks backend server availability and the status of configured external services.
 */
export async function checkServerHealth(): Promise<{
  status: string;
  timestamp: string;
  services: Record<string, boolean>;
}> {
  const res = await fetch(`${BASE_URL}/health`);
  if (!res.ok) throw new Error('Health check failed');
  return res.json();
}

/**
 * Synchronizes the authenticated user's profile metadata with the backend database.
 * Failures are swallowed because this sync is non-fatal.
 */
export async function syncUserToServer(payload: {
  userId: string;
  username: string;
  friendCode?: string;
  avatarUrl?: string;
}): Promise<void> {
  try {
    await fetch(`${BASE_URL}/users/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-fatal sync
  }
}

/**
 * Permanently deletes a user's account data on the backend server.
 */
export async function deleteAccountApi(userId: string): Promise<void> {
  const res = await fetch(`${BASE_URL}/account`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to delete account'));
  }
}

/**
 * Reads a browser File as a base64 data URL, uploads it to `/api/upload`,
 * and returns the hosted image URL.
 */
export async function uploadImageFile(file: File): Promise<string> {
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const res = await fetch(`${BASE_URL}/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type || 'image/png',
      dataBase64,
    }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to upload image'));
  }

  const data = (await res.json()) as { url: string };
  return data.url;
}

// =============================================================================
// Mod Discovery, Dependencies & Recommendations
// =============================================================================

/**
 * Searches for Minecraft mods across Modrinth and/or CurseForge using either
 * a plain query string or a full SearchFilterOptions object.
 */
export async function searchMods(
  queryOrOptions: string | SearchFilterOptions,
  loader = 'forge',
  version = '1.21.1'
): Promise<{
  results: ModItem[];
  source: string;
  total: number;
  page: number;
  pageSize: number;
}> {
  const opts: SearchFilterOptions =
    typeof queryOrOptions === 'string'
      ? { query: queryOrOptions, loader, version, page: 1, limit: 10, source: 'both' }
      : queryOrOptions;

  const params = new URLSearchParams({
    q: opts.query || '',
    loader: opts.loader || 'forge',
    version: opts.version || '1.21.1',
    category: opts.category || 'all',
    source: opts.source || 'both',
    page: String(opts.page || 1),
    limit: String(opts.limit || 10),
  });

  const res = await fetch(`${BASE_URL}/search?${params.toString()}`);
  if (!res.ok) throw new Error('Search failed');
  return res.json();
}

/**
 * Resolves required dependencies for a single mod targeting a specific loader and Minecraft version.
 * Returns an empty array if the request fails.
 */
export async function resolveModDependencies(
  mod: ModItem,
  loader = 'forge',
  gameVersion = '1.21.1'
): Promise<ModItem[]> {
  const res = await fetch(`${BASE_URL}/resolve-mod-dependencies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mod, loader, gameVersion }),
  });
  if (!res.ok) return [];
  const data = await res.json();
  return data.dependencies || [];
}

/**
 * Runs a full dependency graph analysis (missing dependencies and cycles)
 * across an entire list of installed mods.
 */
export async function analyzeDependencies(mods: ModItem[]): Promise<DependencyAnalysisResult> {
  const res = await fetch(`${BASE_URL}/analyze-dependencies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mods }),
  });
  if (!res.ok) throw new Error('Failed to analyze dependencies');
  return res.json();
}

/**
 * Fetches smart mod recommendations based on the currently installed mods,
 * modloader, and Minecraft version.
 */
export async function getRecommendations(
  mods: ModItem[],
  loader = 'forge',
  version = '1.21.1'
): Promise<ModItem[]> {
  const res = await fetch(`${BASE_URL}/recommendations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mods, loader, gameVersion: version }),
  });
  if (!res.ok) return [];
  const data = await res.json();
  return data.recommendations || [];
}

/**
 * Requests a downloadable modpack archive (CurseForge or Modrinth format) as a binary Blob.
 */
export async function exportModpackZip(modpack: Modpack, format = 'curseforge'): Promise<Blob> {
  const res = await fetch(`${BASE_URL}/modpacks/${modpack.id}/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modpack, format }),
  });
  if (!res.ok) throw new Error('Failed to export modpack zip');
  return res.blob();
}

// =============================================================================
// Modpack CRUD & Mod Management
// =============================================================================

/**
 * Lists all modpacks owned by or shared with the specified user.
 */
export async function listModpacks(userId?: string, username?: string): Promise<Modpack[]> {
  const params = new URLSearchParams();
  if (userId) params.set('userId', userId);
  if (username) params.set('username', username);
  const query = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${BASE_URL}/modpacks${query}`);
  if (!res.ok) throw new Error('Failed to list modpacks');
  const data = await res.json();
  return data.modpacks || [];
}

/**
 * Fetches a single modpack by ID.
 * Throws ModpackNotFoundError on 404 and ModpackAccessError on 403.
 */
export async function getModpack(
  id: string,
  userId?: string,
  username?: string
): Promise<Modpack> {
  const params = new URLSearchParams();
  if (userId) params.set('userId', userId);
  if (username) params.set('username', username);
  const query = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${BASE_URL}/modpacks/${id}${query}`);
  if (res.status === 404) {
    throw new ModpackNotFoundError(id);
  }
  if (res.status === 403) {
    throw new ModpackAccessError(id);
  }
  if (!res.ok) throw new Error('Failed to fetch modpack');
  return res.json();
}

/**
 * Creates a new modpack project on the server.
 */
export async function createModpack(payload: {
  title: string;
  description?: string;
  imageUrl?: string;
  contributors?: string[];
  pendingInvites?: string[];
  minecraftVersion?: string;
  modLoader?: Modpack['modLoader'];
  createdBy?: string;
  creatorName?: string;
}): Promise<Modpack> {
  const res = await fetch(`${BASE_URL}/modpacks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to create modpack'));
  return res.json();
}

/**
 * Partially updates an existing modpack's metadata, mod list, or invite list.
 */
export async function updateModpack(
  id: string,
  payload: Partial<Modpack> & { userId?: string }
): Promise<Modpack> {
  const res = await fetch(`${BASE_URL}/modpacks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to update modpack'));
  return res.json();
}

/**
 * Adds a single mod to a modpack's persisted mod list.
 */
export async function addModToPackApi(
  modpackId: string,
  mod: ModItem,
  userId?: string
): Promise<ModItem> {
  const res = await fetch(`${BASE_URL}/modpacks/${modpackId}/mods`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(userId ? { 'x-user-id': userId } : {}),
    },
    body: JSON.stringify(mod),
  });
  if (!res.ok) throw new Error('Failed to add mod to modpack');
  return res.json();
}

/**
 * Removes a single mod from a modpack on the server.
 */
export async function removeModFromPackApi(
  modpackId: string,
  modId: string,
  userId?: string
): Promise<void> {
  const res = await fetch(
    `${BASE_URL}/modpacks/${modpackId}/mods/${encodeURIComponent(modId)}`,
    {
      method: 'DELETE',
      headers: userId ? { 'x-user-id': userId } : undefined,
    }
  );
  if (!res.ok) throw new Error('Failed to remove mod from modpack');
}

/**
 * Records or toggles a 'yes'/'no' vote on a mod and returns the updated vote tally.
 */
export async function voteModApi(
  modpackId: string,
  modId: string,
  vote: 'yes' | 'no',
  user: string,
  actorUserId?: string
): Promise<{ modId: string; votes: { yes: string[]; no: string[] } }> {
  const res = await fetch(
    `${BASE_URL}/modpacks/${modpackId}/mods/${encodeURIComponent(modId)}/vote`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(actorUserId ? { 'x-user-id': actorUserId } : {}),
        ...(user ? { 'x-username': user } : {}),
      },
      body: JSON.stringify({
        vote,
        user,
        userId: actorUserId || user,
        actorUserId: actorUserId || undefined,
      }),
    }
  );
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to record mod vote'));
  return res.json();
}

/**
 * Persists a new comment on a specific mod within a modpack.
 */
export async function commentModApi(
  modpackId: string,
  modId: string,
  comment: ModComment,
  actorUserId?: string
): Promise<ModComment> {
  const res = await fetch(
    `${BASE_URL}/modpacks/${modpackId}/mods/${encodeURIComponent(modId)}/comments`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(actorUserId ? { 'x-user-id': actorUserId } : {}),
        ...(comment.user ? { 'x-username': comment.user } : {}),
      },
      body: JSON.stringify({
        id: comment.id,
        text: comment.text,
        user: comment.user,
        userId: actorUserId || undefined,
        createdAt: comment.createdAt,
      }),
    }
  );
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to post mod comment'));
  return res.json();
}

/**
 * Deletes a modpack project by ID.
 */
export async function deleteModpack(id: string, userId?: string): Promise<void> {
  const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/modpacks/${id}${query}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to delete modpack'));
}

// =============================================================================
// Modpack Invitations
// =============================================================================

/**
 * Sends a collaboration invitation to another user for a specific modpack.
 */
export async function sendModpackInvite(
  modpackId: string,
  payload: {
    invitedUser: string;
    invitedUserId?: string;
    invitedBy?: string;
    invitedById?: string;
  }
): Promise<ModpackInvite> {
  const res = await fetch(`${BASE_URL}/modpacks/${modpackId}/invites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res, 'Failed to send modpack invite'));
  return res.json();
}

/**
 * Lists pending modpack invitations matching the user's username, friend code, or user ID.
 */
export async function listModpackInvites(params?: {
  user?: string;
  friendCode?: string;
  userId?: string;
}): Promise<ModpackInvite[]> {
  const search = new URLSearchParams();
  if (params?.user) search.set('user', params.user);
  if (params?.friendCode) search.set('friendCode', params.friendCode);
  if (params?.userId) search.set('userId', params.userId);
  const query = search.toString() ? `?${search.toString()}` : '';
  const res = await fetch(`${BASE_URL}/invites${query}`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.invites || [];
}

/**
 * Accepts a pending modpack invitation and returns the updated invite and modpack.
 */
export async function acceptModpackInvite(
  inviteId: string,
  payload: { userId?: string; username?: string }
): Promise<{ invite: ModpackInvite; modpack?: Modpack }> {
  const res = await fetch(`${BASE_URL}/invites/${inviteId}/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to accept modpack invite');
  return res.json();
}

/**
 * Declines a pending modpack invitation.
 */
export async function declineModpackInvite(
  inviteId: string,
  payload?: { userId?: string; username?: string }
): Promise<{ invite: ModpackInvite }> {
  const res = await fetch(`${BASE_URL}/invites/${inviteId}/decline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  if (!res.ok) throw new Error('Failed to decline modpack invite');
  return res.json();
}

// =============================================================================
// Friends & Friend Requests
// =============================================================================

/**
 * Lists all accepted friends for the given user ID.
 */
export async function listFriends(userId?: string): Promise<FriendItem[]> {
  if (!userId) return [];
  const res = await fetch(`${BASE_URL}/friends?userId=${encodeURIComponent(userId)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.friends || [];
}

/**
 * Lists both incoming and outgoing pending friend requests for the given user ID.
 */
export async function listFriendRequests(userId?: string): Promise<{
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}> {
  if (!userId) return { incoming: [], outgoing: [] };
  const res = await fetch(`${BASE_URL}/friend-requests?userId=${encodeURIComponent(userId)}`);
  if (!res.ok) return { incoming: [], outgoing: [] };
  return res.json();
}

/**
 * Sends a new friend request to another user identified by their friend code.
 */
export async function sendFriendRequest(payload: {
  fromUserId: string;
  fromUsername: string;
  fromFriendCode: string;
  targetFriendCode: string;
}): Promise<FriendRequest> {
  const res = await fetch(`${BASE_URL}/friends/requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to send friend request'));
  }
  return res.json();
}

/**
 * Accepts an incoming friend request and returns the newly established friend record.
 */
export async function acceptFriendRequest(
  requestId: string,
  userId: string
): Promise<{ request: FriendRequest; friend: FriendItem }> {
  const res = await fetch(`${BASE_URL}/friend-requests/${requestId}/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to accept friend request'));
  }
  return res.json();
}

/**
 * Declines an incoming friend request.
 */
export async function declineFriendRequest(
  requestId: string,
  userId: string
): Promise<{ request: FriendRequest }> {
  const res = await fetch(`${BASE_URL}/friend-requests/${requestId}/decline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to decline friend request'));
  }
  return res.json();
}

/**
 * Removes an existing friend relationship by its ID.
 */
export async function removeFriend(id: string): Promise<void> {
  const res = await fetch(`${BASE_URL}/friends/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to remove friend');
}
