// server/src/__tests__/collabSocket.test.ts
// Real-time integration tests for Socket.IO collaborative modpack rooms:
// user presence, mod add/remove broadcasts, voting, commenting, and disconnects.

import http from 'http';
import { Server } from 'socket.io';
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setupCollaborationSockets } from '../sockets/collabHandler.js';

function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);

    const onEvent = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socket.once(event, onEvent);
  });
}

describe('Socket.IO Collaboration Handler - collabHandler.ts', () => {
  let httpServer: http.Server;
  let ioServer: Server;
  let serverUrl: string;
  const activeClients: ClientSocket[] = [];

  async function connectClient(): Promise<ClientSocket> {
    const client = createClient(serverUrl, {
      transports: ['websocket'],
      forceNew: true,
    });
    activeClients.push(client);
    await waitForEvent<void>(client, 'connect');
    return client;
  }

  beforeAll(async () => {
    httpServer = http.createServer();
    ioServer = new Server(httpServer);
    setupCollaborationSockets(ioServer);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        if (addr && typeof addr === 'object') {
          serverUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterEach(async () => {
    while (activeClients.length > 0) {
      const c = activeClients.pop();
      if (c && c.connected) {
        c.disconnect();
      }
    }
    await new Promise((r) => setTimeout(r, 30));
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      ioServer.close(() => resolve());
    });
  });

  it('tracks room presence on join_room, leave_room, and disconnect', async () => {
    const alice = await connectClient();
    const bob = await connectClient();

    const aliceUsersPromise = waitForEvent<Array<{ username: string }>>(alice, 'room_users');
    alice.emit('join_room', { modpackId: 'pack-room-1', username: 'Alice', color: '#10b981' });
    const usersAfterAlice = await aliceUsersPromise;
    expect(usersAfterAlice.map((u) => u.username)).toEqual(['Alice']);

    const peerJoinedPromise = waitForEvent<{ username: string }>(alice, 'user_joined');
    const bobUsersPromise = waitForEvent<Array<{ username: string }>>(bob, 'room_users');
    bob.emit('join_room', { modpackId: 'pack-room-1', username: 'Bob', color: '#3b82f6' });

    const [joinedPeer, usersAfterBob] = await Promise.all([peerJoinedPromise, bobUsersPromise]);
    expect(joinedPeer.username).toBe('Bob');
    expect(usersAfterBob.map((u) => u.username)).toEqual(['Alice', 'Bob']);

    // Leaving room notifies remaining peer and updates room_users
    const leftPromise = waitForEvent<{ username: string }>(alice, 'user_left');
    const updatedUsersPromise = waitForEvent<Array<{ username: string }>>(alice, 'room_users');
    bob.emit('leave_room', { modpackId: 'pack-room-1' });

    const [leftUser, usersAfterLeave] = await Promise.all([leftPromise, updatedUsersPromise]);
    expect(leftUser.username).toBe('Bob');
    expect(usersAfterLeave.map((u) => u.username)).toEqual(['Alice']);
  });

  it('broadcasts mod_add, mod_remove, mod_vote, and ignores blank mod_comment payloads', async () => {
    const alice = await connectClient();
    const bob = await connectClient();

    const aliceReady = waitForEvent(alice, 'room_users');
    alice.emit('join_room', { modpackId: 'pack-room-2', username: 'Alice' });
    await aliceReady;

    const bobReady = waitForEvent(bob, 'room_users');
    bob.emit('join_room', { modpackId: 'pack-room-2', username: 'Bob' });
    await bobReady;

    // 1. mod_add broadcasts initialized mod to peers (not sender)
    const modAddedPromise = waitForEvent<{
      mod: { id: string; name: string; addedBy: string; votes: { yes: string[]; no: string[] } };
      user: string;
    }>(bob, 'mod_added');

    alice.emit('mod_add', {
      modpackId: 'pack-room-2',
      user: 'Alice',
      mod: {
        id: 'modrinth-sodium',
        externalModId: 'AANobbMI',
        source: 'modrinth',
        name: 'Sodium',
        summary: 'Fast rendering',
        dependencies: [],
      },
    });

    const addedPayload = await modAddedPromise;
    expect(addedPayload.user).toBe('Alice');
    expect(addedPayload.mod.addedBy).toBe('Alice');
    expect(addedPayload.mod.votes).toEqual({ yes: ['Alice'], no: [] });

    // 2. mod_vote broadcasts to the entire room
    const votePromise = waitForEvent<{ modId: string; vote: string; user: string }>(
      alice,
      'mod_voted'
    );
    bob.emit('mod_vote', {
      modpackId: 'pack-room-2',
      modId: 'modrinth-sodium',
      vote: 'yes',
      user: 'Bob',
    });
    const votePayload = await votePromise;
    expect(votePayload).toEqual(
      expect.objectContaining({ modId: 'modrinth-sodium', vote: 'yes', user: 'Bob' })
    );

    // 3. Blank comment is ignored; valid comment is broadcast
    let receivedBlank = false;
    const blankListener = () => {
      receivedBlank = true;
    };
    bob.on('mod_commented', blankListener);
    alice.emit('mod_comment', {
      modpackId: 'pack-room-2',
      modId: 'modrinth-sodium',
      comment: { id: 'c0', user: 'Alice', text: '   ', createdAt: new Date().toISOString() },
    });
    await new Promise((r) => setTimeout(r, 50));
    bob.off('mod_commented', blankListener);
    expect(receivedBlank).toBe(false);

    const commentPromise = waitForEvent<{ modId: string; comment: { id: string; text: string } }>(
      bob,
      'mod_commented'
    );
    alice.emit('mod_comment', {
      modpackId: 'pack-room-2',
      modId: 'modrinth-sodium',
      comment: {
        id: 'c1',
        user: 'Alice',
        text: 'Essential optimization mod!',
        createdAt: new Date().toISOString(),
      },
    });
    const commentPayload = await commentPromise;
    expect(commentPayload.comment.id).toBe('c1');
    expect(commentPayload.comment.text).toBe('Essential optimization mod!');

    // 4. mod_remove broadcasts to peers
    const removePromise = waitForEvent<{ modId: string; user: string }>(alice, 'mod_removed');
    bob.emit('mod_remove', {
      modpackId: 'pack-room-2',
      modId: 'modrinth-sodium',
      user: 'Bob',
    });
    const removePayload = await removePromise;
    expect(removePayload).toEqual(
      expect.objectContaining({ modId: 'modrinth-sodium', user: 'Bob' })
    );
  });

  it('cleans up room membership when a client disconnects unexpectedly', async () => {
    const alice = await connectClient();
    const bob = await connectClient();

    const p1 = waitForEvent(alice, 'room_users');
    alice.emit('join_room', { modpackId: 'pack-room-3', username: 'Alice' });
    await p1;

    const p2 = waitForEvent(bob, 'room_users');
    bob.emit('join_room', { modpackId: 'pack-room-3', username: 'Bob' });
    await p2;

    const leftPromise = waitForEvent<{ username: string }>(alice, 'user_left');
    bob.disconnect();
    const leftUser = await leftPromise;
    expect(leftUser.username).toBe('Bob');
  });
});
