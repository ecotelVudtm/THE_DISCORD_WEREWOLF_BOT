import { SlashCommandBuilder } from 'discord.js';

export const helpCommand = new SlashCommandBuilder()
  .setName('help')
  .setDescription('Hướng dẫn chi tiết cách chơi Ma Sói và cách dùng bot')
  .addStringOption((opt) =>
    opt
      .setName('muc')
      .setDescription('Chọn mục hướng dẫn muốn mở ngay')
      .setRequired(false)
      .addChoices(
        { name: 'Tổng quan & Lệnh nhanh', value: 'overview' },
        { name: 'Vai trò & Luật giải quyết đêm', value: 'roles' },
        { name: 'Hướng dẫn chơi Online (/game)', value: 'online' },
        { name: 'Hướng dẫn chơi Offline (/offline)', value: 'offline' },
      ),
  );
