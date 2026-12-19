import type { BaseMessageOptions } from 'discord.js';
import { summarizeRoleDeck, MIN_PLAYERS } from '../engine/balancer.js';
import { getRole } from '../engine/roles.js';
import type { DeathCause, PlayerState, RoleId, RoleToggleConfig, WinResult } from '../engine/types.js';

export type ViewPayload = Pick<BaseMessageOptions, 'content' | 'embeds' | 'components'>;

export const COLORS = {
  LOBBY: 0x3b4252,
  NIGHT: 0x1e2235,
  DAWN: 0xd49b54,
  DAY: 0x4c6b8a,
  DEFENSE: 0xc97a40,
  JUDGEMENT: 0x9e3b3b,
  VILLAGE_WIN: 0x3e8e68,
  WOLF_WIN: 0x8b2635,
  DRAW: 0x5c6370,
  OFFLINE: 0x524a7a,
  GRAVEYARD: 0x4a4e59,
} as const;

export const GLYPHS = {
  ALIVE: '●',
  DEAD: '○',
  ACTIVE: '▸',
  DONE: '✓',
  SEP: '·',
  DIVIDER: '------------------------',
} as const;

export function cid(mode: 'on' | 'off', action: string, guildId: string, extra?: string): string {
  return extra ? `ww:${mode}:${action}:${guildId}:${extra}` : `ww:${mode}:${action}:${guildId}`;
}

export function formatRelativeTime(endsAtMs: number): string {
  return `<t:${Math.floor(endsAtMs / 1000)}:R>`;
}

export function formatRoleName(role: RoleId | null): string {
  return role ? getRole(role).name : 'Chưa gán';
}

export function formatDeathCause(cause?: DeathCause): string {
  switch (cause) {
    case 'werewolf':
      return 'Bị Sói cắn';
    case 'poison':
      return 'Trúng độc Phù thủy';
    case 'lynch':
      return 'Bị treo cổ';
    case 'hunter':
      return 'Trúng đạn Thợ săn';
    default:
      return 'Đã loại';
  }
}

export function formatWinBanner(winner: WinResult): { title: string; subtitle: string; color: number } {
  if (winner === 'village') {
    return {
      title: 'Phe Dân giành chiến thắng',
      subtitle: 'Toàn bộ Sói đã bị loại bỏ. Làng trở lại bình yên.',
      color: COLORS.VILLAGE_WIN,
    };
  }
  if (winner === 'werewolf') {
    return {
      title: 'Phe Sói giành chiến thắng',
      subtitle: 'Số lượng Sói đã ngang bằng phe Dân. Làng chìm vào bóng tối.',
      color: COLORS.WOLF_WIN,
    };
  }
  return {
    title: 'Ván đấu hòa',
    subtitle: 'Không còn ai sống sót sau đêm định mệnh.',
    color: COLORS.DRAW,
  };
}

export function formatPlayerRoster(
  players: readonly PlayerState[],
  options: { showRoles?: boolean; revealDeadRoles?: boolean; mentionDiscordUsers?: boolean } = {},
): string {
  if (players.length === 0) return 'Chưa có người chơi nào.';
  const { showRoles = false, revealDeadRoles = false, mentionDiscordUsers = false } = options;

  return players
    .map((p) => {
      const marker = p.alive ? GLYPHS.ALIVE : GLYPHS.DEAD;
      const isManual = p.id.startsWith('manual_');
      const name = mentionDiscordUsers && !isManual ? `<@${p.id}>` : p.displayName;
      const showThisRole = showRoles || (!p.alive && revealDeadRoles);
      const rolePart = showThisRole && p.role ? ` ${GLYPHS.SEP} ${formatRoleName(p.role)}` : '';
      const statusPart = !p.alive ? ` *(${formatDeathCause(p.deathCause)})*` : '';
      return `${marker} **${name}**${rolePart}${statusPart}`;
    })
    .join('\n');
}

export function formatRoleComposition(playerCount: number, config: RoleToggleConfig): string {
  if (playerCount < MIN_PLAYERS) {
    return `Cần tối thiểu ${MIN_PLAYERS} người để tự cân bằng vai.`;
  }
  const counts = summarizeRoleDeck(playerCount, config);
  const parts: string[] = [];
  const order: RoleId[] = ['werewolf', 'seer', 'guard', 'witch', 'hunter', 'villager'];
  for (const id of order) {
    const c = counts[id];
    if (c > 0) {
      parts.push(`${getRole(id).name} ×${c}`);
    }
  }
  return parts.join(` ${GLYPHS.SEP} `);
}
