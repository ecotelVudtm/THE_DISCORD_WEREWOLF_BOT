import type { ExtendedFaction, Faction, RoleId } from './types.js';

export type PrivateChannelKey = 'hang-soi' | 'nha-tien-tri' | 'nha-bao-ve' | 'nha-phu-thuy';

export interface RoleDefinition {
  id: RoleId;
  name: string;
  faction: ExtendedFaction;
  aura: Faction;
  unique: boolean;
  nightOrder: number | null;
  privateChannelKey: PrivateChannelKey | null;
  shortDesc: string;
  abilityDesc: string;
}

export const ROLE_REGISTRY: Record<RoleId, RoleDefinition> = {
  villager: {
    id: 'villager',
    name: 'Dân làng',
    faction: 'village',
    aura: 'village',
    unique: false,
    nightOrder: null,
    privateChannelKey: null,
    shortDesc: 'Không có kỹ năng đêm.',
    abilityDesc: 'Thảo luận ban ngày và bỏ phiếu tìm ra Sói ẩn nấp trong làng.',
  },
  seer: {
    id: 'seer',
    name: 'Tiên tri',
    faction: 'village',
    aura: 'village',
    unique: true,
    nightOrder: 40,
    privateChannelKey: 'nha-tien-tri',
    shortDesc: 'Soi phe của 1 người mỗi đêm.',
    abilityDesc: 'Mỗi đêm chọn 1 người chơi để biết người đó thuộc phe Dân hay phe Sói.',
  },
  guard: {
    id: 'guard',
    name: 'Bảo vệ',
    faction: 'village',
    aura: 'village',
    unique: true,
    nightOrder: 20,
    privateChannelKey: 'nha-bao-ve',
    shortDesc: 'Chặn đòn cắn của Sói mỗi đêm.',
    abilityDesc: 'Mỗi đêm bảo vệ 1 người khỏi bị Sói cắn. Không thể bảo vệ cùng 1 người 2 đêm liên tiếp.',
  },
  witch: {
    id: 'witch',
    name: 'Phù thủy',
    faction: 'village',
    aura: 'village',
    unique: true,
    nightOrder: 30,
    privateChannelKey: 'nha-phu-thuy',
    shortDesc: '1 bình cứu và 1 bình độc.',
    abilityDesc: 'Cả ván có 1 bình cứu người bị Sói cắn và 1 bình độc hạ 1 người bất kỳ (xuyên Bảo vệ).',
  },
  hunter: {
    id: 'hunter',
    name: 'Thợ săn',
    faction: 'village',
    aura: 'village',
    unique: true,
    nightOrder: null,
    privateChannelKey: null,
    shortDesc: 'Kéo theo 1 người khi bị loại.',
    abilityDesc: 'Khi bị Sói cắn, trúng độc hoặc bị treo cổ, được quyền bắn hạ 1 người chơi khác chết cùng.',
  },
  werewolf: {
    id: 'werewolf',
    name: 'Sói',
    faction: 'werewolf',
    aura: 'werewolf',
    unique: false,
    nightOrder: 10,
    privateChannelKey: 'hang-soi',
    shortDesc: 'Thống nhất cắn 1 người mỗi đêm.',
    abilityDesc: 'Mỗi đêm thức dậy cùng đồng đội để bàn bạc và chọn 1 nạn nhân.',
  },
};

export const OPTIONAL_SPECIAL_ROLES = ['seer', 'guard', 'witch', 'hunter'] as const;
export type OptionalSpecialRole = (typeof OPTIONAL_SPECIAL_ROLES)[number];

export function getRole(id: RoleId): RoleDefinition {
  return ROLE_REGISTRY[id];
}

export function getRoleList(): RoleDefinition[] {
  return Object.values(ROLE_REGISTRY);
}

export function getOptionalSpecialRoles(): RoleDefinition[] {
  return OPTIONAL_SPECIAL_ROLES.map((id) => ROLE_REGISTRY[id]);
}
