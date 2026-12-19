import { SlashCommandBuilder } from 'discord.js';

export const offlineCommand = new SlashCommandBuilder()
  .setName('offline')
  .setDescription('Trợ lý Quản trò Ma Sói cho nhóm chơi trực tiếp ngoài đời')
  .addSubcommand((sub) =>
    sub.setName('start').setDescription('Mở bàn chơi và Bảng điều khiển Quản trò'),
  )
  .addSubcommand((sub) =>
    sub.setName('panel').setDescription('Mở lại Bảng điều khiển ẩn cho Quản trò'),
  )
  .addSubcommand((sub) =>
    sub.setName('cancel').setDescription('Kết thúc phiên Trợ lý Offline hiện tại'),
  );
