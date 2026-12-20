import type { Message, TextChannel, ThreadChannel } from 'discord.js';
import type { GameEngine } from '../engine/gameEngine.js';
import type { OfflineEngine } from '../engine/offlineEngine.js';
import type { WerewolfArena } from './channelManager.js';

export interface OnlineSession {
  guildId: string;
  arena: WerewolfArena;
  engine: GameEngine;
  lobbyMessage: Message | null;
  matchChannel: TextChannel | ThreadChannel;
  matchThread: ThreadChannel | null;
  activeVillageMessage: Message | null;
  wolfPromptMessage: Message | null;
  witchDraftHeal: boolean;
  witchDraftPoisonId: string | null;
  cupidFirstPick: string | null;
  hoodlumFirstPick: string | null;
  phaseNonce: number;
  timer: NodeJS.Timeout | null;
}

export interface OfflineSession {
  guildId: string;
  channelId: string;
  offlineThread: ThreadChannel | null;
  engine: OfflineEngine;
  publicMessage: Message | null;
  showRoles: boolean;
  manualSelectedPlayerId: string | null;
  discussionTimer: NodeJS.Timeout | null;
  timerNonce: number;
}

export class SessionStore {
  readonly online = new Map<string, OnlineSession>();
  readonly offline = new Map<string, OfflineSession>();
  private readonly locks = new Map<string, Promise<void>>();

  async withGuildLock<T>(guildId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(guildId) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(guildId, prev.then(() => next));
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(guildId) === next) {
        this.locks.delete(guildId);
      }
    }
  }

  clearOnlineTimer(session: OnlineSession): void {
    session.phaseNonce += 1;
    if (session.timer) {
      clearTimeout(session.timer);
      session.timer = null;
    }
  }

  clearOfflineTimer(session: OfflineSession): void {
    session.timerNonce += 1;
    if (session.discussionTimer) {
      clearTimeout(session.discussionTimer);
      session.discussionTimer = null;
    }
  }

  clearAllTimers(): void {
    for (const s of this.online.values()) {
      this.clearOnlineTimer(s);
    }
    for (const s of this.offline.values()) {
      this.clearOfflineTimer(s);
    }
  }
}
