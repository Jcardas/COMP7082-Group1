import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../services/socket';
import type { ModComment, ModItem, UserPresence } from '../types/consts';

/**
 * Represents a collaborating user joining a modpack room.
 */
export interface CollabUser {
  /** Display name of the collaborator. */
  username: string;
  /** Optional hex color used for the user's presence indicator. */
  color?: string;
}

/**
 * Event handler callbacks triggered by incoming real-time Socket.IO collaboration events.
 */
export interface CollabSocketHandlers {
  /** Invoked when another collaborator adds a mod to the active modpack. */
  onModAdded?: (mod: ModItem, user: string) => void;
  /** Invoked when another collaborator removes a mod from the active modpack. */
  onModRemoved?: (modId: string, user: string) => void;
  /** Invoked when another collaborator casts or toggles a vote on a mod. */
  onModVoted?: (modId: string, vote: 'yes' | 'no', user: string) => void;
  /** Invoked when another collaborator posts a comment on a mod. */
  onModCommented?: (modId: string, comment: ModComment) => void;
}

// Fallback color palette assigned deterministically when a user has no explicit color
const DEFAULT_COLORS = ['#3b82f6', '#8b5cf6', '#ec4899', '#06b6d4', '#10b981', '#f59e0b'];

/**
 * Returns the user's explicit color if provided, or deterministically hashes
 * their username to select a consistent color from DEFAULT_COLORS.
 */
function getColorForUser(username: string, explicitColor?: string): string {
  if (explicitColor) return explicitColor;
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  return DEFAULT_COLORS[Math.abs(hash) % DEFAULT_COLORS.length];
}

/**
 * Custom React hook that manages a real-time Socket.IO collaboration session
 * for a specific modpack room. Handles joining/leaving rooms, tracking online
 * presence, dispatching incoming modpack events, and displaying transient activity notifications.
 */
export function useCollabSocket(
  modpackId: string,
  user: string | CollabUser,
  handlers: CollabSocketHandlers = {}
) {
  // Normalize user input (accepts either a plain username string or a CollabUser object)
  const username = typeof user === 'string' ? user : user.username;
  const userColor = getColorForUser(
    username,
    typeof user === 'string' ? undefined : user.color
  );

  // List of users currently connected to this modpack room
  const [activeUsers, setActiveUsers] = useState<UserPresence[]>([]);
  // Transient toast message describing the latest collaborator action
  const [notification, setNotification] = useState<string | null>(null);

  // Ref for the active notification auto-dismiss timeout
  const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Store latest handlers in a ref so socket listeners stay current without re-joining the room
  const handlersRef = useRef<CollabSocketHandlers>(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  /**
   * Displays a transient notification message for 3.5 seconds,
   * resetting the timer if another notification arrives before it expires.
   */
  const showNotification = useCallback((msg: string) => {
    setNotification(msg);
    if (notificationTimerRef.current) {
      clearTimeout(notificationTimerRef.current);
    }
    notificationTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 3500);
  }, []);

  // Manage Socket.IO connection, room membership, and real-time event subscriptions
  useEffect(() => {
    if (!modpackId || !username) {
      return;
    }

    /** Emits a join_room event with the current user's identity and presence color. */
    const joinRoom = () => {
      socket.emit('join_room', {
        modpackId,
        username,
        color: userColor,
      });
    };

    if (!socket.connected) {
      socket.connect();
    }
    joinRoom();

    // Incoming Socket.IO event listeners
    const handleRoomUsers = (users: UserPresence[]) => {
      setActiveUsers(users);
    };

    const handleModAdded = ({ mod, user: actor }: { mod: ModItem; user: string }) => {
      handlersRef.current.onModAdded?.(mod, actor);
      showNotification(`${actor} added "${mod.name}"`);
    };

    const handleModRemoved = ({ modId, user: actor }: { modId: string; user: string }) => {
      handlersRef.current.onModRemoved?.(modId, actor);
      showNotification(`${actor} removed a mod`);
    };

    const handleModVoted = ({
      modId,
      vote,
      user: actor,
    }: {
      modId: string;
      vote: 'yes' | 'no';
      user: string;
    }) => {
      handlersRef.current.onModVoted?.(modId, vote, actor);
      showNotification(`${actor} voted ${vote.toUpperCase()}`);
    };

    const handleModCommented = ({
      modId,
      comment,
    }: {
      modId: string;
      comment: ModComment;
    }) => {
      handlersRef.current.onModCommented?.(modId, comment);
      showNotification(`${comment.user} commented`);
    };

    // Re-join room automatically on reconnect and subscribe to collaboration events
    socket.on('connect', joinRoom);
    socket.on('room_users', handleRoomUsers);
    socket.on('mod_added', handleModAdded);
    socket.on('mod_removed', handleModRemoved);
    socket.on('mod_voted', handleModVoted);
    socket.on('mod_commented', handleModCommented);

    // Cleanup: leave the room, reset presence, remove listeners, and clear pending timers
    return () => {
      socket.emit('leave_room', { modpackId });
      setActiveUsers([]);
      socket.off('connect', joinRoom);
      socket.off('room_users', handleRoomUsers);
      socket.off('mod_added', handleModAdded);
      socket.off('mod_removed', handleModRemoved);
      socket.off('mod_voted', handleModVoted);
      socket.off('mod_commented', handleModCommented);

      if (notificationTimerRef.current) {
        clearTimeout(notificationTimerRef.current);
      }
    };
  }, [modpackId, username, userColor, showNotification]);

  return {
    activeUsers,
    notification,
    showNotification,
  };
}
