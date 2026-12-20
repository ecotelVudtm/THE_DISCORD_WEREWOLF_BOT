import type { BaseMessageOptions } from 'discord.js';
import {
  buildRoleDeck,
  calculateBalanceScore,
  MIN_PLAYERS,
  summarizeRoleDeck,
} from '../engine/balancer.js';
import { FACTION_CARD_COLORS, getRole } from '../engine/roles.js';
import type {
  DeathCause,
  DeckPreset,
  Faction,
  PlayerState,
  RoleId,
  RoleToggleConfig,
  WinResult,
} from '../engine/types.js';

export type ViewPayload = Pick<BaseMessageOptions, 'content' | 'embeds' | 'components'>;

export const COLORS = {
  LOBBY: 0x3b4252,
  NIGHT: 0x1e2235,
  DAWN: 0xd49b54,
  DAY: 0x4c6b8a,
  DEFENSE: 0xc97a40,
  JUDGEMENT: 0x9e3b3b,
  VILLAGE_WIN: FACTION_CARD_COLORS.village,
  WOLF_WIN: FACTION_CARD_COLORS.werewolf,
  TANNER_WIN: FACTION_CARD_COLORS.tanner,
  HOODLUM_WIN: FACTION_CARD_COLORS.hoodlum,
  LOVERS_WIN: 0xb85c7a,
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

export const PRESET_LABELS: Record<DeckPreset, string> = {
  classic: 'Cơ bản (v1)',
  deluxe: 'Mở rộng (Deluxe)',
  chaos: 'Hỗn loạn (Full 20 vai)',
};

export function cid(mode: 'on' | 'off' | 'help', action: string, guildId: string, extra?: string): string {
  return extra ? `ww:${mode}:${action}:${guildId}:${extra}` : `ww:${mode}:${action}:${guildId}`;
}

export function formatRelativeTime(endsAtMs: number): string {
  return `<t:${Math.floor(endsAtMs / 1000)}:R>`;
}

export function formatRoleName(role: RoleId | null): string {
  return role ? getRole(role).name : 'Chưa gán';
}

export function formatRoleWithPoints(role: RoleId): string {
  const r = getRole(role);
  const pts = r.balancePoint >= 0 ? `+${r.balancePoint}` : `${r.balancePoint}`;
  return `${r.name} (${pts})`;
}

export function formatFactionLabel(role: RoleId | null): string {
  if (!role) return 'Chưa rõ';
  if (role === 'tanner') return 'Phe Kẻ chán đời (Nâu)';
  if (role === 'hoodlum') return 'Phe Du côn (Đỏ rượu)';
  const f: Faction = getRole(role).faction;
  if (f === 'werewolf') return 'Phe Sói (Đỏ)';
  return 'Phe Dân (Xanh dương)';
}

export function formatFactionDot(role: RoleId | null): string {
  if (!role) return '⚪';
  if (role === 'tanner') return '🟤';
  if (role === 'hoodlum') return '🟣';
  return getRole(role).faction === 'werewolf' ? '🔴' : '🔵';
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
    case 'lover':
      return 'Chết theo người yêu';
    case 'companion':
      return 'Chết theo bạn đồng hành';
    default:
      return 'Đã loại';
  }
}

export function formatWinBanner(
  winner: WinResult,
  hoodlumWon = false,
): { title: string; subtitle: string; color: number } {
  const extra = hoodlumWon ? '\n\n**Du côn cũng giành chiến thắng kèm** (cả 2 mục tiêu đã chết và Du côn còn sống).' : '';
  if (winner === 'tanner') {
    return {
      title: 'Kẻ chán đời giành chiến thắng',
      subtitle: `Kẻ chán đời đã đạt được nguyện vọng kết thúc cuộc đời.${extra}`,
      color: COLORS.TANNER_WIN,
    };
  }
  if (winner === 'lovers') {
    return {
      title: 'Cặp đôi khác phe giành chiến thắng',
      subtitle: `Tình yêu đã vượt lên trên cả Dân và Sói.${extra}`,
      color: COLORS.LOVERS_WIN,
    };
  }
  if (winner === 'village') {
    return {
      title: 'Phe Dân giành chiến thắng',
      subtitle: `Toàn bộ bầy Sói đã bị loại bỏ. Làng trở lại bình yên.${extra}`,
      color: COLORS.VILLAGE_WIN,
    };
  }
  if (winner === 'werewolf') {
    return {
      title: 'Phe Sói giành chiến thắng',
      subtitle: `Số lượng Sói đã ngang bằng phe Dân. Làng chìm vào bóng tối.${extra}`,
      color: COLORS.WOLF_WIN,
    };
  }
  return {
    title: 'Ván đấu hòa',
    subtitle: `Không còn ai sống sót sau đêm định mệnh.${extra}`,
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
      const rolePart =
        showThisRole && p.role
          ? ` ${GLYPHS.SEP} ${formatFactionDot(p.role)} ${formatRoleName(p.role)}`
          : '';
      const statusPart = !p.alive ? ` *(${formatDeathCause(p.deathCause)})*` : '';
      return `${marker} **${name}**${rolePart}${statusPart}`;
    })
    .join('\n');
}

export function formatBalanceScore(playerCount: number, config: RoleToggleConfig): string {
  if (playerCount < MIN_PLAYERS) return 'Chưa đủ người';
  const score = calculateBalanceScore(buildRoleDeck(playerCount, config));
  const sign = score > 0 ? `+${score}` : `${score}`;
  const tilt =
    score >= 3 ? 'nghiêng Dân' : score <= -3 ? 'nghiêng Sói' : 'khá cân bằng';
  return `**${sign}** *(${tilt})*`;
}

export function formatRoleComposition(playerCount: number, config: RoleToggleConfig): string {
  if (playerCount < MIN_PLAYERS) {
    return `Cần tối thiểu ${MIN_PLAYERS} người để tự cân bằng vai.`;
  }
  const counts = summarizeRoleDeck(playerCount, config);
  const parts: string[] = [];
  for (const [id, count] of Object.entries(counts)) {
    if (!count) continue;
    const r = getRole(id as RoleId);
    parts.push(`${formatFactionDot(id as RoleId)} ${r.name} ×${count}`);
  }
  return `${parts.join(` ${GLYPHS.SEP} `)}\nĐiểm cân bằng: ${formatBalanceScore(playerCount, config)}`;
}
