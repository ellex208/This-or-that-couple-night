/* Dữ liệu nguyên văn 3 cấp độ & 60 câu hỏi - This or That: Couple Night */
'use strict';

window.COUPLE_GAME_DATA = {
  levels: [
    {
      id: 1,
      shortName: 'Cấp 1',
      tag: 'Phá băng',
      title: 'Mức độ 1: Phá băng & Thói quen thường ngày',
      purpose: 'Tạo tiếng cười, nhắc lại kỷ niệm của hai đứa và nhâm nhi những ngụm đầu tiên.',
      autoCount: 15,
      totalCount: 20,
      accent: '#2dd4bf'
    },
    {
      id: 2,
      shortName: 'Cấp 2',
      tag: 'Trêu ghẹo',
      title: 'Mức độ 2: Trêu ghẹo & Khám phá gu yêu',
      purpose: 'Bắt đầu chuyển hướng sang chủ đề tình cảm, tiếp xúc gần gũi và khiêu khích nhẹ.',
      autoCount: 15,
      totalCount: 20,
      accent: '#fb7185'
    },
    {
      id: 3,
      shortName: 'Cấp 3',
      tag: 'Táo bạo 18+',
      title: 'Mức độ 3: Táo bạo 18+ & Chốt hạ',
      purpose: 'Đẩy cảm xúc lên cao nhất, xóa bỏ hoàn toàn ngại ngùng để sẵn sàng bước vào bộ bài Dạo Đầu 2.0.',
      autoCount: 20,
      totalCount: 20,
      accent: '#e11d48'
    }
  ],
  questions: [
    // Mức độ 1: Phá băng & Thói quen thường ngày (1–20)
    { id: 1, level: 1, text: 'Tắt đèn tối om hay bật đèn ngủ mờ ảo?' },
    { id: 2, level: 1, text: 'Ôm từ phía sau hay nằm gối đầu lên tay nhau?' },
    { id: 3, level: 1, text: 'Hẹn hò vào sáng sớm hay đêm khuya?' },
    { id: 4, level: 1, text: 'Ở nhà nấu ăn cùng nhau hay ra ngoài ăn hàng?' },
    { id: 5, level: 1, text: 'Đi du lịch biển hay lên núi săn mây?' },
    { id: 6, level: 1, text: 'Xem phim kinh dị giật mình hay phim hài lãng mạn?' },
    { id: 7, level: 1, text: 'Thức khuya cày phim hay ngủ sớm dậy sớm?' },
    { id: 8, level: 1, text: 'Tặng quà bất ngờ hay hỏi thẳng thứ đối phương thích?' },
    { id: 9, level: 1, text: 'Nhắn tin cả ngày hay tối về gọi điện nói chuyện?' },
    { id: 10, level: 1, text: 'Đi dạo hóng gió ban đêm hay ngồi quán pub nghe nhạc?' },
    { id: 11, level: 1, text: 'Chụp thật nhiều ảnh kỷ niệm hay cất điện thoại tận hưởng khoảnh khắc?' },
    { id: 12, level: 1, text: 'Nghe nhạc chill nhẹ nhàng hay nhạc remix sôi động?' },
    { id: 13, level: 1, text: 'Mặc đồ đôi ra đường hay chỉ cần phối màu giống nhau?' },
    { id: 14, level: 1, text: 'Uống bia lạnh hay rượu trái cây/cocktail ngọt?' },
    { id: 15, level: 1, text: 'Kể chuyện hài cho đối phương cười hay lắng nghe đối phương tâm sự?' },
    { id: 16, level: 1, text: 'Được massage vai gáy hay được gãi đầu thư giãn?' },
    { id: 17, level: 1, text: 'Nắm tay đan ngón hay khoác tay khi đi cạnh nhau?' },
    { id: 18, level: 1, text: 'Hôn trán nhẹ nhàng hay hôn má bất ngờ?' },
    { id: 19, level: 1, text: 'Trời mưa nằm trong chăn hay trời nắng đi chơi xa?' },
    { id: 20, level: 1, text: 'Nhớ lại lần đầu hẹn hò hay lên kế hoạch cho chuyến đi sắp tới?' },

    // Mức độ 2: Trêu ghẹo & Khám phá gu yêu (21–40)
    { id: 21, level: 2, text: 'Chủ động tấn công trước hay thích được đối phương dẫn dắt?' },
    { id: 22, level: 2, text: 'Nhẹ nhàng tình cảm hay dứt khoát, cuồng nhiệt?' },
    { id: 23, level: 2, text: 'Khen bằng lời nói ngọt ngào hay thể hiện trực tiếp bằng hành động?' },
    { id: 24, level: 2, text: 'Thích đối phương mặc đồ rộng thoải mái hay đồ ôm sát gợi cảm?' },
    { id: 25, level: 2, text: 'Nụ hôn sâu kéo dài hay nhiều nụ hôn lướt nhẹ liên tiếp?' },
    { id: 26, level: 2, text: 'Nhìn thẳng vào mắt nhau hay nhắm mắt cảm nhận?' },
    { id: 27, level: 2, text: 'Thì thầm bên tai hay rủ rỉ trò chuyện sát mặt?' },
    { id: 28, level: 2, text: 'Thích mùi nước hoa quyến rũ hay mùi hương tự nhiên trên cơ thể đối phương?' },
    { id: 29, level: 2, text: 'Tắm chung thư giãn hay tắm riêng rồi mới gặp nhau trên giường?' },
    { id: 30, level: 2, text: 'Dạo đầu thật chậm rãi hay vào thẳng vấn đề?' },
    { id: 31, level: 2, text: 'Thích được vuốt ve lưng hay vuốt ve đùi?' },
    { id: 32, level: 2, text: 'Cắn nhẹ trêu ghẹo hay liếm nhẹ kích thích?' },
    { id: 33, level: 2, text: 'Đổi không gian mới (homestay/khách sạn) hay ngay tại phòng ngủ quen thuộc?' },
    { id: 34, level: 2, text: 'Chơi nhạc nền lãng mạn hay giữ không gian yên tĩnh để nghe tiếng của nhau?' },
    { id: 35, level: 2, text: 'Uống một chút men cho lâng lâng hay tỉnh táo hoàn toàn?' },
    { id: 36, level: 2, text: 'Bị đối phương trói tay giữ lại hay tự mình kiểm soát đối phương?' },
    { id: 37, level: 2, text: 'Mặc đồ ngủ lụa mỏng hay không mặc gì dưới lớp chăn?' },
    { id: 38, level: 2, text: 'Hôn từ trên xuống dưới hay từ dưới lên trên?' },
    { id: 39, level: 2, text: 'Thích cảm giác hồi hộp chờ đợi hay bất ngờ ập tới?' },
    { id: 40, level: 2, text: 'Trò chuyện "hư hỏng" qua tin nhắn trước khi gặp hay nói thẳng khi ở cạnh?' },

    // Mức độ 3: Táo bạo 18+ & Chốt hạ (41–60)
    { id: 41, level: 3, text: 'Hôn cổ hay hôn tai?' },
    { id: 42, level: 3, text: 'Dùng tay hay dùng môi?' },
    { id: 43, level: 3, text: 'Khám phá trên giường hay thử ở ghế sofa/bàn?' },
    { id: 44, level: 3, text: 'Cởi đồ từ từ từng món hay cởi thật nhanh?' },
    { id: 45, level: 3, text: 'Bịt mắt để tăng cảm giác hay mở mắt nhìn trọn biểu cảm của đối phương?' },
    { id: 46, level: 3, text: 'Kéo dài màn dạo đầu hơn 20 phút hay vừa đủ rồi "vào trận"?' },
    { id: 47, level: 3, text: 'Thích tốc độ chậm rãi sâu lắng hay nhanh và mạnh mẽ?' },
    { id: 48, level: 3, text: 'Dùng lời nói kích thích trong lúc gần gũi hay tập trung vào hơi thở?' },
    { id: 49, level: 3, text: 'Thích tư thế truyền thống gần gũi hay tư thế mới lạ táo bạo?' },
    { id: 50, level: 3, text: 'Để lại dấu ấn (hickey) trên người đối phương hay giữ bí mật?' },
    { id: 51, level: 3, text: 'Vỗ nhẹ tạo cảm giác kích thích hay siết chặt vòng tay?' },
    { id: 52, level: 3, text: 'Thích được đối phương chiều chuộng hoàn toàn hay cả hai cùng chủ động?' },
    { id: 53, level: 3, text: 'Hiệp 1 nhẹ nhàng rồi hiệp 2 bùng nổ hay cháy hết mình ngay từ đầu?' },
    { id: 54, level: 3, text: 'Dùng thêm phụ kiện hỗ trợ (dây buộc, khăn bịt mắt) hay chỉ dùng cơ thể?' },
    { id: 55, level: 3, text: 'Gần gũi trước gương hay trên giường rộng?' },
    { id: 56, level: 3, text: 'Thích cảm giác được nâng niu hay bị chinh phục?' },
    { id: 57, level: 3, text: 'Thử một điều mới cả hai chưa từng làm hay lặp lại điều cả hai thích nhất?' },
    { id: 58, level: 3, text: 'Dừng lại trêu chọc khi đối phương đang cao trào hay tiếp tục không ngừng nghỉ?' },
    { id: 59, level: 3, text: 'Ngủ ôm nhau ngay sau khi xong hay nằm tâm sự thêm một lúc?' },
    { id: 60, level: 3, text: 'Mở ngay bộ bài Dạo Đầu 2.0 bây giờ hay uống cạn ly này rồi bắt đầu?' }
  ]
};
