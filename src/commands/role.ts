import { SlashCommandBuilder } from 'discord.js';

export const roleCommand = new SlashCommandBuilder()
  .setName('role')
  .setDescription('Xem vai trò, màu phe, kỹ năng và trạng thái hiện tại của riêng bạn');
