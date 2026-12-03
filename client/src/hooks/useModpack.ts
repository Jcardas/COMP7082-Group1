import { useCallback, useEffect, useState } from 'react';
import {
  acceptFriendRequest as apiAcceptFriendRequest,
  acceptModpackInvite as apiAcceptInvite,
  addModToPackApi,
  commentModApi,
  createModpack as apiCreateModpack,
  declineFriendRequest as apiDeclineFriendRequest,
  declineModpackInvite as apiDeclineInvite,
  deleteModpack as apiDeleteModpack,
  getModpack,
  getRecommendations,
  listFriendRequests,
  listFriends,
  listModpackInvites,
  listModpacks,
  ModpackAccessError,
  ModpackNotFoundError,
  removeFriend as apiRemoveFriend,
  removeModFromPackApi,
  resolveModDependencies,
  searchMods,
  type SearchFilterOptions,
  sendFriendRequest as apiSendFriendRequest,
  sendModpackInvite,
  updateModpack as apiUpdateModpack,
  voteModApi,
} from '../services/api';
import { socket } from '../services/socket';
import type {
  FriendItem,
  FriendRequest,
  ModComment,
  ModItem,
  Modpack,
  ModpackInvite,
} from '../types/consts';

// Fallback ISO timestamp used when initializing an empty placeholder modpack
const INITIAL_TIMESTAMP = '2026-01-01T00:00:00.000Z';

/**
 * Pure helper that toggles a user's 'yes' or 'no' vote on a mod.
 * Clicking an already-selected vote removes it; clicking the opposite vote switches it.
 */
function toggleUserVote(votes: { yes: string[]; no: string[] }, user: string, vote: 'yes' | 'no') {
  let newYes = [...votes.yes];
  let newNo = [...votes.no];

  if (vote === 'yes') {
    if (newYes.includes(user)) {
      newYes = newYes.filter((u) => u !== user);
    } else {
      newYes.push(user);
      newNo = newNo.filter((u) => u !== user);
    }
  } else {
    if (newNo.includes(user)) {
      newNo = newNo.filter((u) => u !== user);
    } else {
      newNo.push(user);
      newYes = newYes.filter((u) => u !== user);
    }
  }

  return { yes: newYes, no: newNo };
}

/**
 * Central state-management hook for the MCMC application.
 * Coordinates:
 * - User-scoped modpack CRUD, active modpack loading, and access/not-found errors
 * - Social data (friends, friend requests, and modpack invitations) with periodic polling
 * - Mod search, filtering, pagination, and dynamic mod recommendations
 * - Optimistic mod actions (add with dependency resolution, remove, vote, comment) synced via REST and Socket.IO
 */
export function useModpack(
  modpackId = '',
  currentUser = 'Crafter',
  currentUserId = '',
  currentFriendCode = ''
) {
  // User-scoped collections and error flags
  const [modpacks, setModpacks] = useState<Modpack[]>([]);
  const [modpacksLoaded, setModpacksLoaded] = useState<boolean>(false);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequest[]>([]);
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<FriendRequest[]>([]);
  const [invites, setInvites] = useState<ModpackInvite[]>([]);
  const [notFoundModpackId, setNotFoundModpackId] = useState<string | null>(null);
  const [accessDeniedModpackId, setAccessDeniedModpackId] = useState<string | null>(null);

  // Active modpack workspace state (initialized with a placeholder until fetched)
  const [modpack, setModpack] = useState<Modpack>(() => ({
    id: modpackId,
    title: 'New Modpack',
    description: 'Collaborative Minecraft modpack workspace',
    imageUrl: '/MCMC.png',
    contributors: [],
    pendingInvites: [],
    minecraftVersion: '1.21.1',
    modLoader: 'forge',
    mods: [],
    createdAt: INITIAL_TIMESTAMP,
    updatedAt: INITIAL_TIMESTAMP,
  }));

  // Search filter and pagination state
  const [selectedLoader, setSelectedLoader] = useState<string>('forge');
  const [selectedVersion, setSelectedVersion] = useState<string>('1.21.1');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSource, setSelectedSource] = useState<'both' | 'modrinth' | 'curseforge'>('both');
  const [searchPage, setSearchPage] = useState<number>(1);
  const [searchTotal, setSearchTotal] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Search results and loading state
  const [searchResults, setSearchResults] = useState<ModItem[]>([]);
  const [searchSource, setSearchSource] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);

  // Dynamic recommendations state
  const [recommendations, setRecommendations] = useState<ModItem[]>([]);
  const [isLoadingRecs, setIsLoadingRecs] = useState<boolean>(false);

  /**
   * Executes a mod search using either a raw query string or a partial SearchFilterOptions object,
   * merging omitted fields with current filter state and updating search results.
   */
  const handleSearch = useCallback(
    async (
      queryOrOptions: string | SearchFilterOptions,
      loader = selectedLoader,
      version = selectedVersion
    ) => {
      setIsSearching(true);
      try {
        const opts: SearchFilterOptions =
          typeof queryOrOptions === 'string'
            ? {
                query: queryOrOptions,
                loader,
                version,
                category: selectedCategory,
                source: selectedSource,
                page: 1,
                limit: 10,
              }
            : {
                query: queryOrOptions.query ?? searchQuery,
                loader: queryOrOptions.loader ?? selectedLoader,
                version: queryOrOptions.version ?? selectedVersion,
                category: queryOrOptions.category ?? selectedCategory,
                source: queryOrOptions.source ?? selectedSource,
                page: queryOrOptions.page ?? searchPage,
                limit: queryOrOptions.limit ?? 10,
              };

        setSearchQuery(opts.query || '');
        if (opts.loader) setSelectedLoader(opts.loader);
        if (opts.version) setSelectedVersion(opts.version);
        if (opts.category) setSelectedCategory(opts.category);
        if (opts.source) setSelectedSource(opts.source);
        if (opts.page) setSearchPage(opts.page);

        const data = await searchMods(opts);
        setSearchResults(data.results);
        setSearchSource(data.source);
        setSearchTotal(data.total ?? data.results.length);
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setIsSearching(false);
      }
    },
    [searchPage, searchQuery, selectedCategory, selectedLoader, selectedSource, selectedVersion]
  );

  /**
   * Manually refreshes mod recommendations based on the active modpack's mods, loader, and version.
   */
  const fetchRecommendations = useCallback(async () => {
    setIsLoadingRecs(true);
    try {
      const recs = await getRecommendations(modpack.mods, modpack.modLoader, modpack.minecraftVersion);
      setRecommendations(recs);
    } catch (err) {
      console.error('Error fetching recommendations:', err);
    } finally {
      setIsLoadingRecs(false);
    }
  }, [modpack.minecraftVersion, modpack.modLoader, modpack.mods]);

  /**
   * Re-fetches pending modpack invitations for the current user.
   */
  const refreshInvites = useCallback(async () => {
    if (!currentUserId && !currentFriendCode && !currentUser) return;
    try {
      const list = await listModpackInvites({
        user: currentUser,
        friendCode: currentFriendCode,
        userId: currentUserId,
      });
      setInvites(list);
    } catch (err) {
      console.warn('Could not fetch invites:', err);
    }
  }, [currentFriendCode, currentUser, currentUserId]);

  /**
   * Concurrently refreshes modpacks, friends, friend requests, and modpack invites.
   * Used for background polling and post-action synchronization.
   */
  const refreshSocialAndPacks = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const [packs, friendsList, reqs, inviteList] = await Promise.all([
        listModpacks(currentUserId, currentUser),
        listFriends(currentUserId),
        listFriendRequests(currentUserId),
        listModpackInvites({
          user: currentUser,
          friendCode: currentFriendCode,
          userId: currentUserId,
        }),
      ]);
      setModpacks(packs);
      setModpacksLoaded(true);
      setFriends(friendsList);
      setIncomingFriendRequests(reqs.incoming || []);
      setOutgoingFriendRequests(reqs.outgoing || []);
      setInvites(inviteList);
    } catch (err) {
      console.warn('Background refresh warning:', err);
    }
  }, [currentFriendCode, currentUser, currentUserId]);

  // Initial load of user-scoped modpacks, friends, friend requests, invites, active modpack, and starter search
  useEffect(() => {
    let isMounted = true;

    if (!currentUserId) {
      return () => {
        isMounted = false;
      };
    }

    listModpacks(currentUserId, currentUser)
      .then((packs) => {
        if (isMounted) {
          setModpacks(packs);
          setModpacksLoaded(true);
        }
      })
      .catch((err) => {
        console.warn('Could not list modpacks:', err);
        if (isMounted) setModpacksLoaded(true);
      });

    listFriends(currentUserId)
      .then((list) => {
        if (isMounted) setFriends(list);
      })
      .catch((err) => console.warn('Could not list friends:', err));

    listFriendRequests(currentUserId)
      .then((reqs) => {
        if (isMounted) {
          setIncomingFriendRequests(reqs.incoming || []);
          setOutgoingFriendRequests(reqs.outgoing || []);
        }
      })
      .catch((err) => console.warn('Could not list friend requests:', err));

    listModpackInvites({
      user: currentUser,
      friendCode: currentFriendCode,
      userId: currentUserId,
    })
      .then((list) => {
        if (isMounted) setInvites(list);
      })
      .catch((err) => console.warn('Could not list invites:', err));

    // When no specific modpack is active, populate default starter search results
    if (!modpackId) {
      searchMods({ query: '', loader: 'forge', version: '1.21.1', page: 1, limit: 10 })
        .then((searchData) => {
          if (isMounted) {
            setSearchResults(searchData.results);
            setSearchSource(searchData.source);
            setSearchTotal(searchData.total ?? searchData.results.length);
          }
        })
        .catch((searchErr) => console.error('Initial search error:', searchErr));

      return () => {
        isMounted = false;
      };
    }

    // Fetch the active modpack and align initial search filters to its loader and Minecraft version
    getModpack(modpackId, currentUserId, currentUser)
      .then((pack) => {
        if (!isMounted || !pack) return;
        setNotFoundModpackId(null);
        setAccessDeniedModpackId(null);
        setModpack(pack);
        setSelectedLoader(pack.modLoader);
        setSelectedVersion(pack.minecraftVersion);
        return searchMods({
          query: '',
          loader: pack.modLoader,
          version: pack.minecraftVersion,
          category: 'all',
          source: 'both',
          page: 1,
          limit: 10,
        });
      })
      .then((searchData) => {
        if (isMounted && searchData) {
          setSearchResults(searchData.results);
          setSearchSource(searchData.source);
          setSearchTotal(searchData.total ?? searchData.results.length);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        if (err instanceof ModpackNotFoundError) {
          setNotFoundModpackId(modpackId);
          return;
        }
        if (err instanceof ModpackAccessError) {
          setAccessDeniedModpackId(modpackId);
          return;
        }
        console.warn('Could not fetch modpack from server, loading default starter search:', err);
        searchMods({ query: '', loader: 'forge', version: '1.21.1', page: 1, limit: 10 })
          .then((searchData) => {
            if (isMounted) {
              setSearchResults(searchData.results);
              setSearchSource(searchData.source);
              setSearchTotal(searchData.total ?? searchData.results.length);
            }
          })
          .catch((searchErr) => console.error('Initial search error:', searchErr));
      });

    return () => {
      isMounted = false;
    };
  }, [modpackId, currentUser, currentUserId, currentFriendCode]);

  // Periodic polling (every 8s) to sync incoming friend requests, accepted friends, and modpack invites
  useEffect(() => {
    if (!currentUserId) return;
    const interval = setInterval(() => {
      void refreshSocialAndPacks();
    }, 8000);
    return () => clearInterval(interval);
  }, [currentUserId, refreshSocialAndPacks]);

  // Synchronize recommendations dynamically whenever active modpack mods change
  useEffect(() => {
    let isMounted = true;

    getRecommendations(modpack.mods, modpack.modLoader, modpack.minecraftVersion)
      .then((recs) => {
        if (isMounted) {
          setRecommendations(recs);
        }
      })
      .catch((err) => console.error('Error fetching recommendations:', err));

    return () => {
      isMounted = false;
    };
  }, [modpack.minecraftVersion, modpack.modLoader, modpack.mods]);

  /**
   * Adds a mod (and any auto-resolved required dependencies) to a target modpack.
   * Updates local state optimistically, broadcasts via Socket.IO, and persists to the backend.
   */
  const addModToTargetPack = useCallback(
    async (
      mod: ModItem,
      targetModpackId = modpack.id,
      user = currentUser
    ): Promise<{ addedDeps: ModItem[] }> => {
      const targetPack =
        targetModpackId === modpack.id
          ? modpack
          : modpacks.find((p) => p.id === targetModpackId) || modpack;

      const requiredDeps = await resolveModDependencies(
        mod,
        targetPack.modLoader,
        targetPack.minecraftVersion
      );

      // Attach attribution and default vote/comment structures to the mod and its dependencies
      const allToAdd: ModItem[] = [mod, ...requiredDeps].map((item) => ({
        ...item,
        addedBy: user,
        votes: item.votes || { yes: [user], no: [] },
        comments: item.comments || [],
      }));

      // Deduplicate by internal ID or external platform ID before merging
      const mergeMods = (existing: ModItem[]) => {
        const next = [...existing];
        for (const candidate of allToAdd) {
          if (
              !next.some(
                  (m) =>
                      m.id === candidate.id ||
                      (Boolean(candidate.externalModId) && m.externalModId === candidate.externalModId)
              )
          ) {
            next.push(candidate);
          }
        }
        return next;
      };

      const updatedMods = mergeMods(targetPack.mods);

      if (targetModpackId === modpack.id) {
        setModpack((prev) => ({
          ...prev,
          mods: mergeMods(prev.mods),
        }));
      }

      setModpacks((prev) =>
        prev.map((p) => (p.id === targetModpackId ? { ...p, mods: mergeMods(p.mods) } : p))
      );

      // Broadcast each newly added mod to collaborators in the room
      for (const item of allToAdd) {
        socket.emit('mod_add', {
          modpackId: targetModpackId,
          mod: item,
          user,
        });
      }

      // Persist additions to both the modpack_mods join table and the modpack record
      await Promise.all(
        allToAdd.map((item) => addModToPackApi(targetModpackId, item, currentUserId).catch(() => null))
      );
      apiUpdateModpack(targetModpackId, { mods: updatedMods, userId: currentUserId }).catch(() => {});

      return { addedDeps: requiredDeps };
    },
    [currentUser, currentUserId, modpack, modpacks]
  );

  /** Convenience wrapper to add a mod directly to the currently active modpack. */
  const addMod = useCallback(
    (mod: ModItem, user = currentUser) => {
      void addModToTargetPack(mod, modpack.id, user);
    },
    [addModToTargetPack, currentUser, modpack.id]
  );

  /**
   * Removes a mod from the active modpack optimistically, persists the removal,
   * and broadcasts the event to connected collaborators.
   */
  const removeMod = useCallback(
    (modId: string, user = currentUser) => {
      setModpack((prev) => {
        const nextMods = prev.mods.filter((m) => m.id !== modId);
        removeModFromPackApi(prev.id, modId, currentUserId).catch(() => {});
        apiUpdateModpack(prev.id, { mods: nextMods, userId: currentUserId }).catch(() => {});
        return {
          ...prev,
          mods: nextMods,
        };
      });

      setModpacks((prev) =>
        prev.map((p) =>
          p.id === modpack.id ? { ...p, mods: p.mods.filter((m) => m.id !== modId) } : p
        )
      );

      socket.emit('mod_remove', {
        modpackId: modpack.id,
        modId,
        user,
      });
    },
    [currentUser, currentUserId, modpack.id]
  );

  /**
   * Casts or toggles a 'yes'/'no' vote on a mod optimistically, emits a Socket.IO event,
   * and reconciles local state with the authoritative vote counts returned by the server.
   */
  const voteMod = useCallback(
    (modId: string, vote: 'yes' | 'no', user = currentUser) => {
      const targetPackId = modpack.id;
      setModpack((prev) => ({
        ...prev,
        mods: prev.mods.map((mod) => {
          if (mod.id !== modId) return mod;
          const currentVotes = mod.votes || { yes: [], no: [] };
          return { ...mod, votes: toggleUserVote(currentVotes, user, vote) };
        }),
      }));

      setModpacks((prev) =>
        prev.map((p) =>
          p.id === targetPackId
            ? {
                ...p,
                mods: p.mods.map((mod) => {
                  if (mod.id !== modId) return mod;
                  const currentVotes = mod.votes || { yes: [], no: [] };
                  return { ...mod, votes: toggleUserVote(currentVotes, user, vote) };
                }),
              }
            : p
        )
      );

      socket.emit('mod_vote', {
        modpackId: targetPackId,
        modId,
        vote,
        user,
      });

      if (targetPackId) {
        voteModApi(targetPackId, modId, vote, user, currentUserId)
          .then((result) => {
            if (!result?.votes) return;
            setModpack((prev) =>
              prev.id === targetPackId
                ? {
                    ...prev,
                    mods: prev.mods.map((mod) =>
                      mod.id === modId || mod.id === result.modId
                        ? { ...mod, votes: result.votes }
                        : mod
                    ),
                  }
                : prev
            );
            setModpacks((prev) =>
              prev.map((p) =>
                p.id === targetPackId
                  ? {
                      ...p,
                      mods: p.mods.map((mod) =>
                        mod.id === modId || mod.id === result.modId
                          ? { ...mod, votes: result.votes }
                          : mod
                      ),
                    }
                  : p
              )
            );
          })
          .catch((err) => console.warn('Could not persist mod vote:', err));
      }
    },
    [currentUser, currentUserId, modpack.id]
  );

  /**
   * Appends a new comment to a mod optimistically, broadcasts it over Socket.IO,
   * and persists it via the REST API.
   */
  const commentMod = useCallback(
    (modId: string, text: string, user = currentUser) => {
      const targetPackId = modpack.id;
      const newComment: ModComment = {
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        user,
        text,
        createdAt: new Date().toISOString(),
      };

      const appendComment = (mods: ModItem[]) =>
        mods.map((mod) => {
          if (mod.id !== modId) return mod;
          if ((mod.comments || []).some((c) => c.id === newComment.id)) return mod;
          return {
            ...mod,
            comments: [...(mod.comments || []), newComment],
          };
        });

      setModpack((prev) => ({
        ...prev,
        mods: appendComment(prev.mods),
      }));

      setModpacks((prev) =>
        prev.map((p) => (p.id === targetPackId ? { ...p, mods: appendComment(p.mods) } : p))
      );

      socket.emit('mod_comment', {
        modpackId: targetPackId,
        modId,
        comment: newComment,
      });

      if (targetPackId) {
        commentModApi(targetPackId, modId, newComment, currentUserId).catch((err) =>
          console.warn('Could not persist mod comment:', err)
        );
      }
    },
    [currentUser, currentUserId, modpack.id]
  );

  // ===========================================================================
  // Modpack Project CRUD & Collaboration Invitations
  // ===========================================================================

  /** Creates a new modpack project, prepends it to local state, and refreshes invites. */
  const createNewModpack = useCallback(
    async (payload: {
      title: string;
      description?: string;
      imageUrl?: string;
      contributors?: string[];
      minecraftVersion: string;
      modLoader: Modpack['modLoader'];
    }) => {
      const created = await apiCreateModpack({
        title: payload.title,
        description: payload.description,
        imageUrl: payload.imageUrl,
        pendingInvites: payload.contributors || [],
        minecraftVersion: payload.minecraftVersion || '1.21.1',
        modLoader: payload.modLoader,
        createdBy: currentUserId || currentUser,
        creatorName: currentUser,
      });
      setModpacks((prev) => [created, ...prev]);
      void refreshInvites();
      return created;
    },
    [currentUser, currentUserId, refreshInvites]
  );

  /** Updates a modpack's metadata and syncs both the project list and active workspace state. */
  const editModpackProject = useCallback(
    async (
      id: string,
      payload: {
        title?: string;
        imageUrl?: string;
        contributors?: string[];
        pendingInvites?: string[];
      }
    ) => {
      const updated = await apiUpdateModpack(id, { ...payload, userId: currentUserId });
      setModpacks((prev) => prev.map((p) => (p.id === id ? { ...p, ...updated } : p)));
      if (modpack.id === id) {
        setModpack((prev) => ({ ...prev, ...updated }));
      }
      return updated;
    },
    [currentUserId, modpack.id]
  );

  /** Deletes a modpack project on the server and removes it from local state. */
  const deleteModpackProject = useCallback(
    async (id: string) => {
      await apiDeleteModpack(id, currentUserId);
      setModpacks((prev) => prev.filter((p) => p.id !== id));
    },
    [currentUserId]
  );

  /** Sends a collaborator invitation for a modpack and records it in pendingInvites. */
  const inviteContributor = useCallback(
    async (targetPackId: string, usernameOrCode: string) => {
      const cleaned = usernameOrCode.trim();
      if (!cleaned) return;

      const createdInvite = await sendModpackInvite(targetPackId, {
        invitedUser: cleaned,
        invitedBy: currentUser,
        invitedById: currentUserId,
      });

      const inviteLabel = createdInvite.invitedUser || cleaned;

      setModpacks((prev) =>
        prev.map((p) => {
          if (p.id !== targetPackId) return p;
          const pending = p.pendingInvites || [];
          return pending.includes(inviteLabel)
            ? p
            : { ...p, pendingInvites: [...pending, inviteLabel] };
        })
      );

      if (modpack.id === targetPackId) {
        setModpack((prev) => {
          const pending = prev.pendingInvites || [];
          return pending.includes(inviteLabel)
            ? prev
            : { ...prev, pendingInvites: [...pending, inviteLabel] };
        });
      }

      void refreshInvites();
    },
    [currentUser, currentUserId, modpack.id, refreshInvites]
  );

  /** Accepts an incoming modpack invitation and merges the newly joined modpack into state. */
  const acceptInvite = useCallback(
    async (inviteId: string) => {
      const { invite, modpack: updatedPack } = await apiAcceptInvite(inviteId, {
        userId: currentUserId,
        username: currentUser,
      });

      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));

      if (updatedPack) {
        setModpacks((prev) => {
          const exists = prev.some((p) => p.id === updatedPack.id);
          return exists
            ? prev.map((p) => (p.id === updatedPack.id ? { ...p, ...updatedPack } : p))
            : [updatedPack, ...prev];
        });
      } else {
        void refreshSocialAndPacks();
      }

      if (modpack.id === invite.modpackId && updatedPack) {
        setModpack((prev) => ({ ...prev, ...updatedPack }));
      }
    },
    [currentUser, currentUserId, modpack.id, refreshSocialAndPacks]
  );

  /** Declines a pending modpack invitation and clears it from local invite lists. */
  const declineInvite = useCallback(
    async (inviteId: string) => {
      const { invite } = await apiDeclineInvite(inviteId, {
        userId: currentUserId,
        username: currentUser,
      });

      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));

      setModpacks((prev) =>
        prev.map((p) => {
          if (p.id !== invite.modpackId) return p;
          return {
            ...p,
            pendingInvites: (p.pendingInvites || []).filter(
              (u) => u.toLowerCase() !== invite.invitedUser.toLowerCase()
            ),
          };
        })
      );

      if (modpack.id === invite.modpackId) {
        setModpack((prev) => ({
          ...prev,
          pendingInvites: (prev.pendingInvites || []).filter(
            (u) => u.toLowerCase() !== invite.invitedUser.toLowerCase()
          ),
        }));
      }
    },
    [currentUser, currentUserId, modpack.id]
  );

  // ===========================================================================
  // Friend Requests & Friends CRUD
  // ===========================================================================

  /** Sends a new friend request by target friend code and appends it to outgoing requests. */
  const sendFriendRequestAction = useCallback(
    async (targetFriendCode: string) => {
      const req = await apiSendFriendRequest({
        fromUserId: currentUserId,
        fromUsername: currentUser,
        fromFriendCode: currentFriendCode,
        targetFriendCode: targetFriendCode.trim().toUpperCase(),
      });
      setOutgoingFriendRequests((prev) => [...prev, req]);
      return req;
    },
    [currentFriendCode, currentUser, currentUserId]
  );

  /** Accepts an incoming friend request and adds the new friend to the friends list. */
  const acceptFriendRequestAction = useCallback(
    async (requestId: string) => {
      const { friend } = await apiAcceptFriendRequest(requestId, currentUserId);
      setIncomingFriendRequests((prev) => prev.filter((r) => r.id !== requestId));
      setFriends((prev) => {
        if (prev.some((f) => f.id === friend.id || f.userId === friend.userId)) return prev;
        return [...prev, friend];
      });
      return friend;
    },
    [currentUserId]
  );

  /** Declines an incoming friend request and removes it from local state. */
  const declineFriendRequestAction = useCallback(
    async (requestId: string) => {
      await apiDeclineFriendRequest(requestId, currentUserId);
      setIncomingFriendRequests((prev) => prev.filter((r) => r.id !== requestId));
    },
    [currentUserId]
  );

  /** Removes an existing friend on the server and filters them out of local state. */
  const deleteFriend = useCallback(async (id: string) => {
    await apiRemoveFriend(id);
    setFriends((prev) => prev.filter((f) => f.id !== id));
  }, []);

  // ===========================================================================
  // Remote State Synchronizers (triggered by incoming Socket.IO events)
  // ===========================================================================

  /** Merges a mod added by a remote collaborator into the active modpack if not already present. */
  const applyRemoteModAdded = useCallback((mod: ModItem, user: string) => {
    setModpack((prev) => {
      if (prev.mods.some((m) => m.id === mod.id)) return prev;
      return {
        ...prev,
        mods: [
          ...prev.mods,
          { ...mod, addedBy: user, votes: mod.votes || { yes: [user], no: [] } },
        ],
      };
    });
  }, []);

  /** Removes a mod deleted by a remote collaborator from the active modpack. */
  const applyRemoteModRemoved = useCallback((modId: string) => {
    setModpack((prev) => ({
      ...prev,
      mods: prev.mods.filter((m) => m.id !== modId),
    }));
  }, []);

  /** Applies a remote collaborator's vote toggle (ignoring echoed events from the current user). */
  const applyRemoteModVoted = useCallback(
    (modId: string, vote: 'yes' | 'no', user: string) => {
      if (user === currentUser) return;
      setModpack((prev) => ({
        ...prev,
        mods: prev.mods.map((mod) => {
          if (mod.id !== modId) return mod;
          const currentVotes = mod.votes || { yes: [], no: [] };
          return { ...mod, votes: toggleUserVote(currentVotes, user, vote) };
        }),
      }));
    },
    [currentUser]
  );

  /** Appends a remote collaborator's comment (ignoring echoed events and duplicate IDs). */
  const applyRemoteModCommented = useCallback(
    (modId: string, comment: ModComment) => {
      if (comment.user === currentUser) return;
      setModpack((prev) => ({
        ...prev,
        mods: prev.mods.map((mod) => {
          if (mod.id !== modId) return mod;
          if ((mod.comments || []).some((c) => c.id === comment.id)) return mod;
          return {
            ...mod,
            comments: [...(mod.comments || []), comment],
          };
        }),
      }));
    },
    [currentUser]
  );

  // Filter setter wrappers
  const updateLoader = useCallback((loader: string) => {
    setSelectedLoader(loader);
  }, []);

  const updateVersion = useCallback((version: string) => {
    setSelectedVersion(version);
  }, []);

  // Derived convenience values for consumers
  const installedModIds = new Set(modpack.mods.map((m) => m.id));
  const isNotFound = notFoundModpackId === modpackId;
  const isAccessDenied = accessDeniedModpackId === modpackId;

  return {
    modpacks: currentUserId ? modpacks : [],
    modpacksLoaded: currentUserId ? modpacksLoaded : false,
    modpack,
    setModpack,
    isNotFound,
    isAccessDenied,
    friends: currentUserId ? friends : [],
    incomingFriendRequests: currentUserId ? incomingFriendRequests : [],
    outgoingFriendRequests: currentUserId ? outgoingFriendRequests : [],
    invites: currentUserId ? invites : [],
    sendFriendRequest: sendFriendRequestAction,
    acceptFriendRequest: acceptFriendRequestAction,
    declineFriendRequest: declineFriendRequestAction,
    deleteFriend,
    createNewModpack,
    editModpackProject,
    deleteModpackProject,
    inviteContributor,
    acceptInvite,
    declineInvite,
    selectedLoader,
    selectedVersion,
    selectedCategory,
    selectedSource,
    searchPage,
    searchTotal,
    searchQuery,
    updateLoader,
    updateVersion,
    setSelectedCategory,
    setSelectedSource,
    setSearchPage,
    installedModIds,
    searchResults,
    searchSource,
    isSearching,
    handleSearch,
    recommendations,
    isLoadingRecs,
    fetchRecommendations,
    addMod,
    addModToTargetPack,
    removeMod,
    voteMod,
    commentMod,
    applyRemoteModAdded,
    applyRemoteModRemoved,
    applyRemoteModVoted,
    applyRemoteModCommented,
  };
}
