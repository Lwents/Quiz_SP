# Bluetooth và kết nối tầm gần

**Mục tiêu:** Chọn đúng Bluetooth cho ứng dụng tầm ngắn, ít dữ liệu, và phân biệt nó với mạng Wi-Fi dùng để truy cập Internet hằng ngày.

## Ôn lại kiến thức cần có

- **Năng lượng và pin.** Thiết bị chạy bằng pin (tai nghe, đồng hồ, chuột không dây) rất cần tiết kiệm điện. Phát sóng càng mạnh và càng xa thì càng tốn pin.
- **Đơn vị khoảng cách** là mét. Phạm vi "tầm gần" thường chỉ vài mét đến vài chục mét.
- **Wi-Fi và LAN không dây** (bài trước): Wi-Fi nối nhiều máy vào mạng cục bộ và Internet.
- **Dải ISM** là dải tần dùng chung, sẽ học kỹ ở bài *Tần số, vật cản và dải ISM*. Ở đây chỉ cần biết Bluetooth và Wi-Fi 2,4 GHz cùng nằm trong loại dải này nên có thể nhiễu lẫn nhau.

## Hình dung: nói thầm và nói qua micro

Bluetooth giống như **nói thầm với người ngồi cạnh**: ít tốn sức, chỉ nghe được ở gần, đủ để trao đổi những điều nhỏ. Wi-Fi giống như **nói qua micro trong hội trường**: nhiều người nghe được, phủ rộng hơn, nhưng tốn công suất hơn và cần có người điều phối.

## Bluetooth dùng để làm gì?

Bluetooth được thiết kế cho liên kết **tầm gần, năng lượng thấp** giữa các thiết bị cá nhân. Những ví dụ dễ thấy:

- điện thoại với tai nghe
- máy tính với chuột hoặc bàn phím
- thiết bị y tế và cảm biến cầm tay

Các thiết bị này trao đổi gói dữ liệu nhỏ hoặc luồng âm thanh trong phạm vi hạn chế.

## Vì sao không thay Wi-Fi bằng Bluetooth?

Một máy tính để bàn truy cập Internet, xem video và tải tài liệu liên tục cần vùng phủ sóng, dung lượng và cách quản trị phù hợp hơn. Hãy chọn công nghệ theo bốn tiêu chí: **khoảng cách**, **lưu lượng**, **mức tiêu thụ điện** và **số thiết bị**.

| Tiêu chí | Bluetooth | Wi-Fi |
| --- | --- | --- |
| Khoảng cách | Ngắn | Phủ một phòng, một tầng hoặc cả tòa nhà |
| Lưu lượng | Nhỏ đến vừa (trạng thái, âm thanh) | Lớn (video, tải tài liệu, Internet) |
| Điện năng | Tiết kiệm | Tốn hơn |
| Số thiết bị | Ít, thường là thiết bị cá nhân | Nhiều thiết bị dùng chung |
| Ví dụ | Tai nghe, chuột, cảm biến | Máy tính trong lớp học, văn phòng |

## Ví dụ trong slide: ứng dụng cảnh báo tiếp xúc gần

Slide lấy ứng dụng **Bluezone** làm ví dụ cho việc phát hiện thiết bị ở gần nhau. Điều cần hiểu là Bluetooth giúp **ước lượng sự hiện diện trong cự ly ngắn**: điện thoại này "nghe thấy" điện thoại kia. Nó không tự biết chắc hai người đã tiếp xúc trực tiếp, và cũng không biết vị trí GPS của họ.

## Ba câu hỏi để chọn công nghệ

1. **Thiết bị nào?** Tai nghe, chuột, bàn phím thường là kết nối cá nhân. Laptop truy cập mạng trường thường dùng Wi-Fi.
2. **Dữ liệu nhiều hay ít?** Vài trạng thái cảm biến khác hẳn video chất lượng cao.
3. **Có cần đi xa không?** Cầu vô tuyến, mạng di động hoặc vệ tinh phục vụ các khoảng cách và kiểu triển khai khác.

## Những chỗ dễ nhầm

- **Bluetooth không phải "Wi-Fi yếu".** Nó là công nghệ khác, tối ưu cho tầm gần và tiết kiệm điện.
- **Bluetooth không cho biết vị trí.** Nó chỉ cho biết có thiết bị ở gần.
- **Nhiều thiết bị cùng dùng 2,4 GHz có thể nhiễu nhau**, nên chuột Bluetooth đôi khi giật khi Wi-Fi đang tải nặng.

## Tóm tắt

- Bluetooth dành cho liên kết tầm gần, năng lượng thấp giữa thiết bị cá nhân.
- Wi-Fi dành cho nhiều máy dùng chung mạng cục bộ và Internet.
- Chọn theo khoảng cách, lưu lượng, điện năng và số thiết bị.
- Bluetooth ước lượng sự hiện diện ở gần, không xác định vị trí.

## Tự kiểm tra

1. Một bảng quảng cáo cần phát một mẩu thông tin ngắn cho điện thoại ở gần. Một phòng máy cần cho 30 máy tính dùng Internet. Trường hợp nào hợp với kết nối tầm gần, trường hợp nào cần WLAN? Giải thích bằng nhu cầu lưu lượng và số thiết bị.
2. Vì sao ứng dụng Bluezone không thể biết bạn đang ở địa điểm nào?
3. Vì sao tai nghe không dây thường dùng Bluetooth thay vì Wi-Fi?

**Đáp án.** (1) Bảng quảng cáo: kết nối tầm gần, vì dữ liệu ít và chỉ cần phục vụ thiết bị ở gần. Phòng máy: WLAN, vì có 30 thiết bị và lưu lượng Internet liên tục. (2) Vì Bluetooth chỉ phát hiện thiết bị ở gần nhau, không đo vị trí như GPS. (3) Vì tai nghe cần tiết kiệm pin và chỉ nối với một thiết bị ở gần.

*Đọc slide K74 số 1, trang 78–82.*
