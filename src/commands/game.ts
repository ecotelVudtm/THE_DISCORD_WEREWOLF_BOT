import { SlashCommandBuilder } from 'discord.js';

export const gameCommand = new SlashCommandBuilder()
  .setName('game')
  .setDescription('Quản trò Ma Sói Online tự động trên Discord')
  .addSubcommand((sub) =>
    sub.setName('setup').setDescription('Khởi tạo danh mục 🐺 MA SÓI và phòng #phuong-phap-choi'),
  )
  .addSubcommand((sub) =>
    sub.setName('create').setDescription('Tạo sảnh chờ ván Ma Sói Online mới tại #sanh-cho'),
  )
  .addSubcommand((sub) =>
    sub.setName('start').setDescription('Bắt đầu ván đấu, gom Voice và tạo Thread riêng'),
  )
  .addSubcommand((sub) =>
    sub.setName('gather').setDescription('Kéo toàn bộ người đã đăng ký từ kênh thoại khác vào Phòng Voice Chính'),
  )
  .addSubcommand((sub) =>
    sub.setName('status').setDescription('Xem nhanh trạng thái ván đấu đang chạy'),
  )
  .addSubcommand((sub) =>
    sub.setName('roles').setDescription('Xem nhanh danh sách 20 vai trò theo màu phe'),
  )
  .addSubcommand((sub) =>
    sub.setName('cancel').setDescription('Hủy ván đấu hiện tại, đóng Thread và đặt lại quyền kênh'),
  );
