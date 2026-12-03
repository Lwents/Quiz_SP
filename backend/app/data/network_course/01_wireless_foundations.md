# Mạng không dây giải quyết bài toán gì?

**Mục tiêu:** Sau bài này, bạn giải thích được mạng không dây hoạt động bằng gì, khi nào nên dùng, và vì sao chất lượng đường truyền có thể thay đổi.

## Ôn lại kiến thức cần có

- **Sóng điện từ (Vật lý 12).** Ánh sáng, sóng radio, sóng vi-ba và tia hồng ngoại đều là sóng điện từ, chỉ khác nhau về tần số. Chúng truyền được cả trong không khí lẫn trong chân không mà không cần dây dẫn.
- **Cường độ sóng giảm khi ra xa nguồn.** Đứng càng xa loa thì nghe càng nhỏ. Sóng vô tuyến cũng vậy, và còn bị tường, sàn, vật kim loại hấp thụ hoặc chặn lại.
- **LAN (mạng cục bộ)** là mạng nối các máy trong một phạm vi nhỏ như phòng học hay văn phòng.
- **Tốc độ truyền dữ liệu** tính bằng bit trên giây: $1\ \text{Mb/s}$ là một triệu bit mỗi giây. Một **byte** gồm 8 bit.
- **Thông lượng (throughput)** là lượng dữ liệu thực sự truyền được trong một giây. Nó thường thấp hơn tốc độ ghi trên thiết bị.

## Một câu hỏi để bắt đầu

Vì sao ở nhà bạn dùng Wi-Fi mà không kéo dây mạng tới từng phòng? Vì kéo dây tốn công, tốn tiền và mất tính di động. Mạng không dây cho các thiết bị trao đổi dữ liệu qua sóng điện từ, thay cho một đoạn dây nối trực tiếp.

Nhưng "không dây" không phải một công nghệ duy nhất. Điện thoại kết nối Wi-Fi, hai tòa nhà nối bằng cầu vô tuyến và một xe đang chạy dùng mạng di động đều không dây, nhưng phạm vi và cách tổ chức của chúng rất khác nhau.

## Chọn mạng theo bài toán

| Bài toán | Loại mạng | Cách hoạt động |
| --- | --- | --- |
| Nhiều thiết bị trong một vùng nhỏ như lớp học, văn phòng | **WLAN / Wi-Fi** | Máy trạm thường kết nối qua một **Access Point (AP)** |
| Nối hai mạng LAN có dây bị ngăn cách (hai tòa nhà bị chia bởi đường lớn) | **Cầu nối vô tuyến** | Thiết bị ở mỗi đầu đóng vai trò cầu nối |
| Người dùng di chuyển qua nhiều vùng phủ sóng | **Mạng di động** | Hạ tầng nhà mạng giúp duy trì kết nối khi đổi trạm |
| Không có hạ tầng cố định, cần triển khai nhanh | **Mạng tùy biến** | Các nút tự kết nối và chuyển tiếp gói tin cho nhau (học kỹ ở phần MANET) |

Ví dụ: hội trường cần Wi-Fi cho người dự họp; khu cứu hộ sau thiên tai cần liên lạc dựng nhanh; hai tòa nhà đều có LAN nhưng khó kéo cáp thì dùng cầu vô tuyến.

Câu hỏi đầu tiên khi chọn mạng luôn là: **Ai cần liên lạc với ai, ở khoảng cách nào, và đã có hạ tầng sẵn hay chưa?**

## Đổi lại sự linh hoạt là gì?

Không dây tiện nhưng có cái giá phải trả:

- **Suy hao:** sóng yếu dần theo khoảng cách và bị tường, sàn, vật kim loại làm yếu thêm.
- **Nhiễu:** các thiết bị khác dùng sóng gần tần số của bạn có thể làm hỏng tín hiệu.
- **Dùng chung kênh:** các thiết bị chia sẻ cùng một môi trường nên phải xếp lịch ai được phát khi nào.
- **Bảo mật:** tín hiệu lan ra không gian nên có thể bị nghe lén hoặc gây nhiễu từ xa. Vì vậy cần cấu hình bảo mật và khảo sát vị trí đặt thiết bị.

**Ví dụ về dùng chung.** Giả sử một AP cho thông lượng thực tế khoảng 300 Mb/s. Nếu 30 máy cùng tải nặng một lúc, mỗi máy chỉ còn khoảng $300 / 30 = 10$ Mb/s, và thực tế còn thấp hơn vì máy nào cũng tốn thời gian chờ đến lượt. Đó là lý do một lớp học đông người thường thấy Wi-Fi chậm.

## Những chỗ dễ nhầm

- **Vùng phủ sóng rộng không có nghĩa là tốc độ cao cho từng người.** Phủ rộng nói về khoảng cách, còn tốc độ mỗi người phụ thuộc số máy chia sẻ.
- **Không dây không mặc định là không an toàn**, nhưng bạn phải bật mã hóa và đặt mật khẩu mạnh.
- **Mọi mạng không dây đều là Wi-Fi.** Mạng di động, Bluetooth, cầu vô tuyến và mạng tùy biến là các loại khác.

## Tóm tắt

- Mạng không dây dùng sóng điện từ thay cho dây nối.
- Chọn loại mạng theo: ai liên lạc với ai, khoảng cách, có hạ tầng hay không.
- Đổi lại sự linh hoạt là suy hao, nhiễu, dùng chung kênh và rủi ro bảo mật.
- Thông lượng mỗi người giảm khi nhiều máy chia sẻ một AP.

## Tự kiểm tra

1. Hai phòng cách nhau một sân, mỗi phòng đã có LAN. Bạn sẽ cân nhắc kéo cáp hay dùng cầu vô tuyến dựa trên những yếu tố nào?
2. Chọn loại mạng phù hợp cho từng tình huống: (a) hội trường 200 người dự họp, (b) khu cứu hộ sau lũ chưa có hạ tầng, (c) xe buýt đang chạy qua nhiều quận.
3. Một AP cho thông lượng thực tế khoảng 120 Mb/s và có 12 máy cùng tải nặng. Mỗi máy được khoảng bao nhiêu?

**Đáp án.** (1) Các yếu tố gồm khả năng thi công (kéo cáp qua sân có được phép và có tốn công không), khoảng cách và tầm nhìn thẳng giữa hai đầu, nhiễu, bảo mật, chi phí, và độ ổn định cần đạt. Cáp thường ổn định hơn; cầu vô tuyến dựng nhanh hơn nhưng cần tầm nhìn tốt và cấu hình bảo mật. (2) (a) WLAN/Wi-Fi với nhiều AP; (b) mạng tùy biến vì chưa có hạ tầng; (c) mạng di động vì người dùng di chuyển qua nhiều vùng phủ sóng. (3) Khoảng $120 / 12 = 10$ Mb/s mỗi máy, và thực tế thường thấp hơn.

*Đọc slide K74 số 1, trang 6–53.*
