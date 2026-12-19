import { SlashCommandBuilder } from 'discord.js';

export const gameCommand = new SlashCommandBuilder()
  .setName('game')
  .setDescription('Quản trò Ma Sói Online tự động trên Discord')
  .addSubcommand((sub) =>
    sub.setName('setup').setDescription('Khởi tạo hoặc kiểm tra khu vực kênh 🐺 MA SÓI'),
  )
  .addSubcommand((sub) =>
    sub.setName('create').setDescription('Tạo sảnh chờ ván Ma Sói Online mới'),
  )
  .addSubcommand((sub) =>
    sub.setName('start').setDescription('Bắt đầu ván đấu trong sảnh chờ hiện tại'),
  )
  .addSubcommand((sub) =>
    sub.setName('status').setDescription('Xem nhanh trạng thái ván đấu đang chạy'),
  )
  .addSubcommand((sub) =>
    sub.setName('roles').setDescription('Xem danh sách và kỹ năng các vai trò'),
  )
  .addSubcommand((sub) =>
    sub.setName('cancel').setDescription('Hủy ván đấu hiện tại và đặt lại quyền kênh'),
  );
