# Wi-Fi, 802.11 và các thế hệ tốc độ

**Mục tiêu:** Phân biệt vai trò PHY và MAC, nhớ các mốc 802.11 thường gặp và giải thích được MIMO, MU-MIMO, beamforming bằng lời của mình.

## Ôn lại kiến thức cần có

- **Tần số và đơn vị.** $1\ \text{GHz} = 10^9\ \text{Hz}$, nên 2,4 GHz là 2,4 tỷ dao động mỗi giây. Wi-Fi hoạt động ở các dải 2,4 GHz và 5 GHz.
- **Bit và byte.** Một byte có 8 bit. Tốc độ mạng tính bằng Mb/s (megabit mỗi giây), còn dung lượng tệp tính bằng MB (megabyte). Đổi từ Mb/s sang MB/s thì **chia cho 8**.
- **Mô hình phân tầng.** Mạng được chia thành các tầng, mỗi tầng lo một việc. **Tầng vật lý** lo tín hiệu truyền đi như thế nào. **Tầng liên kết dữ liệu** lo việc thiết bị nào được truyền khi nhiều thiết bị dùng chung đường truyền.
- **Ăng-ten** là bộ phận phát và thu sóng vô tuyến.

## Wi-Fi và họ chuẩn 802.11

Wi-Fi là cách triển khai mạng cục bộ không dây, dựa trên họ chuẩn **IEEE 802.11**. Chuẩn này quy định hai phần:

- **PHY** (tầng vật lý): tín hiệu được truyền như thế nào (dải tần, cách mã hóa, tốc độ).
- **MAC** (điều khiển truy cập môi trường): khi nhiều thiết bị dùng chung một kênh thì thiết bị nào được phát. Bài CSMA/CA nói về phần này.

## Các mốc trong slide

| Chuẩn | Tên thương mại | Ý chính để nhớ |
| --- | --- | --- |
| 802.11b | — | 2,4 GHz, tốc độ danh nghĩa 11 Mb/s |
| 802.11a | — | 5 GHz, tốc độ danh nghĩa 54 Mb/s; qua vật cản thường khó hơn 2,4 GHz |
| 802.11g | — | 2,4 GHz, tốc độ danh nghĩa 54 Mb/s, tương thích với 802.11b |
| 802.11n | Wi-Fi 4 | Dùng 2,4 hoặc 5 GHz; đưa nhiều ăng-ten MIMO vào khai thác |
| 802.11ac | Wi-Fi 5 | Tập trung vào 5 GHz, kênh rộng và nhiều luồng dữ liệu |
| 802.11ax | Wi-Fi 6 | Cải thiện hiệu quả khi nhiều thiết bị cùng kết nối; slide nhắc MU-MIMO và BSS Color |
| 802.11be | Wi-Fi 7 | Thế hệ được giới thiệu cuối phần chuẩn Wi-Fi của slide |

### Tốc độ danh nghĩa không phải tốc độ tải tệp

Các con số trong bảng là **tốc độ danh nghĩa của chuẩn**, tức mức tối đa trên lý thuyết. Ví dụ 802.11g có tốc độ danh nghĩa 54 Mb/s, và $54 / 8 = 6{,}75$ MB/s. Nghĩa là tải tệp 100 MB cần ít nhất khoảng $100 / 6{,}75 \approx 15$ giây, ngay cả khi mọi điều kiện đều tốt. Thực tế còn lâu hơn vì khoảng cách, tường, số người dùng, cấu hình kênh và thiết bị ở hai đầu.

## Từ một ăng-ten đến nhiều luồng

- **SISO** dùng một đường phát và một đường thu.
- **MIMO** dùng nhiều ăng-ten và đặc tính của đường truyền vô tuyến để tăng độ tin cậy hoặc truyền nhiều **luồng không gian** cùng lúc. Hãy hình dung một con đường có thêm làn xe: chỉ có ích khi cả hai đầu và điều kiện đường đều hỗ trợ.
- **SU-MIMO** phục vụ **một** thiết bị nhận tại một thời điểm, dù dùng nhiều luồng.
- **MU-MIMO** cho phép chia khả năng đó giữa **nhiều** thiết bị. Giống một nhân viên có nhiều tay: SU-MIMO phục vụ trọn một khách rồi mới sang khách khác, còn MU-MIMO phục vụ nhiều khách cùng lúc.
- **Beamforming** điều chỉnh cách phát để tín hiệu mạnh hơn về hướng thiết bị nhận, thay vì tỏa đều mọi hướng như bóng đèn. Nó giống đèn pin rọi vào một chỗ. Beamforming cải thiện chất lượng liên kết trong điều kiện phù hợp, nhưng **không** bảo đảm tốc độ không đổi ở mọi khoảng cách.

## Những chỗ dễ nhầm

- **Số lớn hơn không phải lúc nào cũng nhanh hơn.** Tốc độ danh nghĩa chỉ là mức trần.
- **Thiết bị hai đầu đều phải hỗ trợ.** AP Wi-Fi 6 mà điện thoại chỉ hỗ trợ Wi-Fi 4 thì liên kết bị giới hạn theo điện thoại.
- **Dải 5 GHz nhanh hơn nhưng yếu hơn qua vật cản** so với 2,4 GHz (xem bài *Tần số, vật cản và dải ISM*).

## Tóm tắt

- 802.11 quy định PHY (cách truyền tín hiệu) và MAC (ai được phát).
- Các mốc: b (11 Mb/s), a và g (54 Mb/s), n (MIMO), ac (5 GHz, nhiều luồng), ax (hiệu quả khi đông thiết bị), be (Wi-Fi 7).
- Tốc độ danh nghĩa chia 8 là MB/s tối đa lý thuyết.
- MIMO là nhiều ăng-ten; MU-MIMO phục vụ nhiều thiết bị; beamforming hướng tín hiệu về phía thiết bị nhận.

## Tự kiểm tra

1. Vì sao AP chuẩn nhanh hơn vẫn có thể cho trải nghiệm chậm trong một lớp đông người? Trả lời theo ba ý: tài nguyên dùng chung, suy hao/nhiễu và khả năng của máy trạm.
2. Một liên kết Wi-Fi có tốc độ danh nghĩa 54 Mb/s. Tốc độ lý thuyết tối đa tính bằng MB/s là bao nhiêu?
3. Điểm khác nhau giữa SU-MIMO và MU-MIMO là gì?

**Đáp án.** (1) Tài nguyên dùng chung: nhiều máy chia nhau thời gian phát của AP. Suy hao và nhiễu: ngồi xa hoặc bị tường chắn thì tín hiệu yếu, nhiễu làm phải gửi lại. Khả năng máy trạm: máy cũ ít ăng-ten hoặc không hỗ trợ chuẩn mới thì không tận dụng được AP mạnh. (2) $54 / 8 = 6{,}75$ MB/s. (3) SU-MIMO phục vụ một thiết bị tại một thời điểm, MU-MIMO chia khả năng cho nhiều thiết bị cùng lúc.

*Đọc slide K74 số 1, trang 49–77.*
