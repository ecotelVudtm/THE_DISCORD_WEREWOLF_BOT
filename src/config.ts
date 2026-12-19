import 'dotenv/config';

export interface TimerConfig {
  nightMainSec: number;
  nightWitchSec: number;
  hunterShotSec: number;
  dayDiscussionSec: number;
  nominationSec: number;
  defenseSec: number;
  judgementSec: number;
}

export interface BotConfig {
  token: string;
  clientId: string;
  devGuildId?: string;
  timers: TimerConfig;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(): BotConfig {
  const token = process.env.DISCORD_TOKEN?.trim() ?? '';
  const clientId = process.env.CLIENT_ID?.trim() ?? '';
  const devGuildId = process.env.DEV_GUILD_ID?.trim() || undefined;

  return {
    token,
    clientId,
    devGuildId,
    timers: {
      nightMainSec: parsePositiveInt(process.env.TIMER_NIGHT_MAIN_SEC, 45),
      nightWitchSec: parsePositiveInt(process.env.TIMER_NIGHT_WITCH_SEC, 25),
      hunterShotSec: parsePositiveInt(process.env.TIMER_HUNTER_SHOT_SEC, 30),
      dayDiscussionSec: parsePositiveInt(process.env.TIMER_DAY_DISCUSSION_SEC, 180),
      nominationSec: parsePositiveInt(process.env.TIMER_NOMINATION_SEC, 45),
      defenseSec: parsePositiveInt(process.env.TIMER_DEFENSE_SEC, 60),
      judgementSec: parsePositiveInt(process.env.TIMER_JUDGEMENT_SEC, 30),
    },
  };
}
