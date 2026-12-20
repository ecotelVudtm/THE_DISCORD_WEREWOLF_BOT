import type { Faction, OptionalRoleId, PlayerState, RoleId, SeerAura } from './types.js';

export const FACTION_CARD_COLORS = {
  village: 0x3b74b5,
  werewolf: 0x9e2a2b,
  tanner: 0x9a6324,
  hoodlum: 0x7a2336,
} as const;

export interface RoleDefinition {
  id: RoleId;
  name: string;
  englishName: string;
  faction: Faction;
  cardColor: number;
  balancePoint: number;
  aura: SeerAura;
  unique: boolean;
  nightOrder: number | null;
  wakesNight1Only: boolean;
  wakesEveryNight: boolean;
  oneTimeUse: boolean;
  shortDesc: string;
  abilityDesc: string;
}

export const ROLE_REGISTRY: Record<RoleId, RoleDefinition> = {
  villager: {
    id: 'villager',
    name: 'Dân làng',
    englishName: 'Villager',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 1,
    aura: 'village',
    unique: false,
    nightOrder: null,
    wakesNight1Only: false,
    wakesEveryNight: false,
    oneTimeUse: false,
    shortDesc: 'Không có kỹ năng đêm.',
    abilityDesc: 'Thảo luận ban ngày và bỏ phiếu tìm ra Sói ẩn nấp trong làng.',
  },
  seer: {
    id: 'seer',
    name: 'Tiên tri',
    englishName: 'Seer',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 7,
    aura: 'village',
    unique: true,
    nightOrder: 70,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: false,
    shortDesc: 'Soi phe 1 người mỗi đêm.',
    abilityDesc: 'Mỗi đêm chỉ 1 người để biết thuộc phe Dân hay phe Sói.',
  },
  apprentice_seer: {
    id: 'apprentice_seer',
    name: 'Tiên tri tập sự',
    englishName: 'Apprentice Seer',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 4,
    aura: 'village',
    unique: true,
    nightOrder: null,
    wakesNight1Only: false,
    wakesEveryNight: false,
    oneTimeUse: false,
    shortDesc: 'Kế vị khi Tiên tri chết.',
    abilityDesc: 'Nếu Tiên tri bị loại, bạn trở thành Tiên tri mới và soi từ đêm tiếp theo.',
  },
  guard: {
    id: 'guard',
    name: 'Bảo vệ',
    englishName: 'Bodyguard',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 3,
    aura: 'village',
    unique: true,
    nightOrder: 40,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: false,
    shortDesc: 'Bảo vệ 1 người mỗi đêm.',
    abilityDesc: 'Mỗi đêm bảo vệ 1 người khỏi bị Sói cắn. Không bảo vệ cùng 1 người 2 đêm liên tiếp.',
  },
  witch: {
    id: 'witch',
    name: 'Phù thủy',
    englishName: 'Witch',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 4,
    aura: 'village',
    unique: true,
    nightOrder: 60,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: true,
    shortDesc: '1 bình cứu và 1 bình độc.',
    abilityDesc: 'Cả ván có 1 bình cứu nạn nhân của Sói và 1 bình độc hạ 1 người bất kỳ (xuyên Bảo vệ).',
  },
  hunter: {
    id: 'hunter',
    name: 'Thợ săn',
    englishName: 'Hunter',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 3,
    aura: 'village',
    unique: true,
    nightOrder: null,
    wakesNight1Only: false,
    wakesEveryNight: false,
    oneTimeUse: true,
    shortDesc: 'Kéo theo 1 người khi chết.',
    abilityDesc: 'Khi bị loại khỏi ván đấu, được quyền bắn hạ 1 người chơi khác chết cùng ngay lập tức.',
  },
  priest: {
    id: 'priest',
    name: 'Tu sĩ',
    englishName: 'Priest',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 3,
    aura: 'village',
    unique: true,
    nightOrder: 50,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: true,
    shortDesc: 'Ban phước bất tử 1 đêm (1 lần).',
    abilityDesc: 'Dùng 1 lần duy nhất cả ván: chọn 1 người để miễn nhiễm cả Sói cắn lẫn bình độc trong đêm đó.',
  },
  doppelganger: {
    id: 'doppelganger',
    name: 'Nhân bản',
    englishName: 'Doppelganger',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: -2,
    aura: 'village',
    unique: true,
    nightOrder: 15,
    wakesNight1Only: true,
    wakesEveryNight: false,
    oneTimeUse: true,
    shortDesc: 'Sao chép vai khi mẫu chết.',
    abilityDesc: 'Đêm đầu tiên chọn 1 người chơi khác. Khi người đó chết, bạn nhận vai trò và phe của họ.',
  },
  diseased: {
    id: 'diseased',
    name: 'Người bệnh',
    englishName: 'Diseased',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 3,
    aura: 'village',
    unique: true,
    nightOrder: null,
    wakesNight1Only: false,
    wakesEveryNight: false,
    oneTimeUse: false,
    shortDesc: 'Sói cắn bạn sẽ bị bỏ đói 1 đêm.',
    abilityDesc: 'Nếu bạn bị Sói cắn chết, phe Sói không thể giết ai vào đêm kế tiếp.',
  },
  spellcaster: {
    id: 'spellcaster',
    name: 'Người phù phép',
    englishName: 'Spellcaster',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 1,
    aura: 'village',
    unique: true,
    nightOrder: 90,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: false,
    shortDesc: 'Khóa mic/chat 1 người ngày mai.',
    abilityDesc: 'Mỗi đêm chọn 1 người chơi. Người đó không được phép nói hoặc chat suốt ngày hôm sau.',
  },
  pi: {
    id: 'pi',
    name: 'Thám tử',
    englishName: 'P.I.',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 3,
    aura: 'village',
    unique: true,
    nightOrder: 80,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: true,
    shortDesc: 'Soi cụm 3 người cạnh nhau (1 lần).',
    abilityDesc: 'Dùng 1 lần cả ván: kiểm tra xem mục tiêu hoặc 2 người ngồi sát cạnh có ít nhất 1 Sói hay không.',
  },
  troublemaker: {
    id: 'troublemaker',
    name: 'Kẻ phá rối',
    englishName: 'Troublemaker',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: -3,
    aura: 'village',
    unique: true,
    nightOrder: 100,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: true,
    shortDesc: 'Treo cổ 2 người vào ngày mai (1 lần).',
    abilityDesc: 'Dùng 1 lần cả ván trong đêm: ngày hôm sau làng sẽ bỏ phiếu treo cổ 2 lần thay vì 1.',
  },
  cupid: {
    id: 'cupid',
    name: 'Thần tình yêu',
    englishName: 'Cupid',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: -3,
    aura: 'village',
    unique: true,
    nightOrder: 10,
    wakesNight1Only: true,
    wakesEveryNight: false,
    oneTimeUse: true,
    shortDesc: 'Ghép đôi 2 người đêm đầu.',
    abilityDesc: 'Đêm đầu tiên chọn 2 người thành cặp đôi. Nếu 1 người chết, người kia chết theo. Cặp đôi khác phe thắng khi chỉ còn 2 người.',
  },
  drunk: {
    id: 'drunk',
    name: 'Say rượu',
    englishName: 'Drunk',
    faction: 'village',
    cardColor: FACTION_CARD_COLORS.village,
    balancePoint: 4,
    aura: 'village',
    unique: true,
    nightOrder: null,
    wakesNight1Only: false,
    wakesEveryNight: false,
    oneTimeUse: false,
    shortDesc: 'Tỉnh rượu nhận vai ẩn vào đêm 3.',
    abilityDesc: 'Hai đêm đầu chỉ là Dân làng bình thường. Đến đầu đêm 3, bạn nhận vai bí mật dự phòng của ván đấu.',
  },
  werewolf: {
    id: 'werewolf',
    name: 'Sói',
    englishName: 'Werewolf',
    faction: 'werewolf',
    cardColor: FACTION_CARD_COLORS.werewolf,
    balancePoint: -6,
    aura: 'werewolf',
    unique: false,
    nightOrder: 30,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: false,
    shortDesc: 'Thống nhất cắn 1 người mỗi đêm.',
    abilityDesc: 'Hằng đêm thức dậy cùng bầy Sói để chọn 1 nạn nhân ăn thịt.',
  },
  fang_face: {
    id: 'fang_face',
    name: 'Nanh sói',
    englishName: 'Fang Face',
    faction: 'werewolf',
    cardColor: FACTION_CARD_COLORS.werewolf,
    balancePoint: -5,
    aura: 'werewolf',
    unique: true,
    nightOrder: 30,
    wakesNight1Only: false,
    wakesEveryNight: false,
    oneTimeUse: false,
    shortDesc: 'Chỉ dậy đêm 1 hoặc khi còn 1 mình.',
    abilityDesc: 'Đêm đầu tiên biết mặt bầy Sói. Từ đêm 2 sẽ ngủ yên cho đến khi là con Sói duy nhất còn sống.',
  },
  dire_wolf: {
    id: 'dire_wolf',
    name: 'Sói tuyết',
    englishName: 'Dire Wolf',
    faction: 'werewolf',
    cardColor: FACTION_CARD_COLORS.werewolf,
    balancePoint: -4,
    aura: 'werewolf',
    unique: true,
    nightOrder: 25,
    wakesNight1Only: false,
    wakesEveryNight: true,
    oneTimeUse: true,
    shortDesc: 'Chọn 1 bạn đồng hành đêm 1.',
    abilityDesc: 'Đi săn cùng bầy Sói. Đêm đầu tiên chọn 1 người đồng hành; nếu người đó chết, bạn chết theo.',
  },
  cursed: {
    id: 'cursed',
    name: 'Bị nguyền',
    englishName: 'Cursed',
    faction: 'werewolf',
    cardColor: FACTION_CARD_COLORS.werewolf,
    balancePoint: -3,
    aura: 'village',
    unique: true,
    nightOrder: null,
    wakesNight1Only: false,
    wakesEveryNight: false,
    oneTimeUse: false,
    shortDesc: 'Theo Dân, bị Sói cắn sẽ hóa Sói.',
    abilityDesc: 'Khởi đầu thuộc phe Dân (Tiên tri soi ra Dân). Nếu bị Sói cắn trúng, bạn sống sót và biến thành Sói.',
  },
  tanner: {
    id: 'tanner',
    name: 'Kẻ chán đời',
    englishName: 'Tanner',
    faction: 'solo',
    cardColor: FACTION_CARD_COLORS.tanner,
    balancePoint: -2,
    aura: 'village',
    unique: true,
    nightOrder: null,
    wakesNight1Only: false,
    wakesEveryNight: false,
    oneTimeUse: false,
    shortDesc: 'Thắng ngay khi bị giết.',
    abilityDesc: 'Bạn thấy cuộc đời tẻ nhạt. Bạn giành chiến thắng duy nhất nếu bị giết hoặc treo cổ.',
  },
  hoodlum: {
    id: 'hoodlum',
    name: 'Du côn',
    englishName: 'Hoodlum',
    faction: 'solo',
    cardColor: FACTION_CARD_COLORS.hoodlum,
    balancePoint: 0,
    aura: 'village',
    unique: true,
    nightOrder: 20,
    wakesNight1Only: true,
    wakesEveryNight: false,
    oneTimeUse: true,
    shortDesc: '2 mục tiêu phải chết và bạn sống.',
    abilityDesc: 'Đêm đầu tiên chọn 2 người khác. Khi ván đấu kết thúc, bạn thắng kèm nếu cả 2 người đó đã chết và bạn còn sống.',
  },
};

export const OPTIONAL_ROLE_IDS: readonly OptionalRoleId[] = [
  'seer',
  'apprentice_seer',
  'guard',
  'witch',
  'hunter',
  'priest',
  'doppelganger',
  'diseased',
  'spellcaster',
  'pi',
  'troublemaker',
  'cupid',
  'drunk',
  'fang_face',
  'dire_wolf',
  'cursed',
  'tanner',
  'hoodlum',
];

export const VILLAGE_ROLE_IDS: readonly RoleId[] = [
  'villager',
  'seer',
  'apprentice_seer',
  'guard',
  'witch',
  'hunter',
  'priest',
  'doppelganger',
  'diseased',
  'spellcaster',
  'pi',
  'troublemaker',
  'cupid',
  'drunk',
];

export const WOLF_ROLE_IDS: readonly RoleId[] = ['werewolf', 'fang_face', 'dire_wolf', 'cursed'];
export const SOLO_ROLE_IDS: readonly RoleId[] = ['tanner', 'hoodlum'];

export function getRole(id: RoleId): RoleDefinition {
  return ROLE_REGISTRY[id];
}

export function getRoleList(): RoleDefinition[] {
  return Object.values(ROLE_REGISTRY);
}

export function getRolesByFaction(): {
  village: RoleDefinition[];
  werewolf: RoleDefinition[];
  solo: RoleDefinition[];
} {
  return {
    village: VILLAGE_ROLE_IDS.map((id) => ROLE_REGISTRY[id]),
    werewolf: WOLF_ROLE_IDS.map((id) => ROLE_REGISTRY[id]),
    solo: SOLO_ROLE_IDS.map((id) => ROLE_REGISTRY[id]),
  };
}

export function isWolfPackMember(player: Pick<PlayerState, 'role' | 'turnedWolf'>): boolean {
  if (!player.role) return false;
  if (player.role === 'werewolf' || player.role === 'dire_wolf' || player.role === 'fang_face') {
    return true;
  }
  return player.role === 'cursed' && player.turnedWolf;
}

export function canHuntTonight(
  player: Pick<PlayerState, 'id' | 'role' | 'alive' | 'turnedWolf'>,
  allPlayers: readonly PlayerState[],
  round: number,
): boolean {
  if (!player.alive || !isWolfPackMember(player)) return false;
  if (player.role === 'fang_face' && round > 1) {
    const otherAliveWolves = allPlayers.filter(
      (p) => p.alive && p.id !== player.id && isWolfPackMember(p),
    );
    return otherAliveWolves.length === 0;
  }
  return true;
}

export function getEffectiveAura(player: Pick<PlayerState, 'role' | 'turnedWolf'>): SeerAura {
  if (!player.role) return 'village';
  if (player.role === 'cursed') {
    return player.turnedWolf ? 'werewolf' : 'village';
  }
  return ROLE_REGISTRY[player.role].aura;
}

export function getEffectiveFaction(player: Pick<PlayerState, 'role' | 'turnedWolf'>): Faction {
  if (!player.role) return 'village';
  if (player.role === 'cursed') {
    return player.turnedWolf ? 'werewolf' : 'village';
  }
  return ROLE_REGISTRY[player.role].faction;
}
