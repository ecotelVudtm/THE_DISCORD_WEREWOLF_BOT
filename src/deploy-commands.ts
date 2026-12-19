import { REST, Routes } from 'discord.js';
import { allCommands } from './commands/index.js';
import { loadConfig } from './config.js';

async function main(): Promise<void> {
  const config = loadConfig();
  if (!config.token || !config.clientId) {
    console.error('Thiếu DISCORD_TOKEN hoặc CLIENT_ID trong tệp .env.');
    process.exit(1);
  }

  const rest = new REST({ version: '10' }).setToken(config.token);
  const body = allCommands.map((cmd) => cmd.toJSON());

  if (config.devGuildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.devGuildId), { body });
    console.log(`Đã đăng ký ${body.length} lệnh slash cho máy chủ ${config.devGuildId}.`);
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body });
    console.log(`Đã đăng ký ${body.length} lệnh slash toàn cầu (Global).`);
  }
}

main().catch((err) => {
  console.error('Đăng ký lệnh slash thất bại:', err);
  process.exit(1);
});
