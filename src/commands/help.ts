import { SlashCommandBuilder } from 'discord.js';

export const helpCommand = new SlashCommandBuilder()
  .setName('help')
  .setDescription('Hướng dẫn chi tiết cách chơi Ma Sói và danh sách 20 vai trò')
  .addStringOption((opt) =>
    opt
      .setName('muc')
      .setDescription('Chọn mục hướng dẫn muốn mở ngay')
      .setRequired(false)
      .addChoices(
        { name: 'Tổng quan & Điều kiện thắng', value: 'overview' },
        { name: 'Phe Dân (Xanh dương - 14 vai)', value: 'village' },
        { name: 'Phe Sói & Phe thứ 3 (Đỏ / Nâu / Đỏ rượu)', value: 'wolves' },
        { name: 'Cách chơi Online & Offline', value: 'modes' },
      ),
  );
