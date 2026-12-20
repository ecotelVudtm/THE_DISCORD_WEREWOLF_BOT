import { Client, Events, GatewayIntentBits } from 'discord.js';
import { loadConfig } from './config.js';
import { routeInteraction } from './discord/interactionRouter.js';
import { OfflineController } from './discord/offlineController.js';
import { OnlineController } from './discord/onlineController.js';
import { SessionStore } from './discord/sessionStore.js';
import { enforceVoiceState } from './discord/voiceManager.js';

const config = loadConfig();
if (!config.token) {
  console.error('Thiếu DISCORD_TOKEN trong tệp .env. Sao chép .env.example thành .env và điền token.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
  ],
});

const store = new SessionStore();
let onlineController: OnlineController | null = null;
const offlineController = new OfflineController(store, config.timers);

client.once(Events.ClientReady, (readyClient) => {
  onlineController = new OnlineController(store, config.timers, readyClient.user.id);
  console.log(`Đã đăng nhập bot: ${readyClient.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!onlineController) return;
  await routeInteraction(interaction, onlineController, offlineController, store);
});

client.on(Events.VoiceStateUpdate, async (_oldState, newState) => {
  const session = store.online.get(newState.guild.id);
  if (!session) return;
  await enforceVoiceState(session.arena, session.engine, newState);
});

function shutdown(): void {
  store.clearAllTimers();
  void client.destroy();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

void client.login(config.token);
