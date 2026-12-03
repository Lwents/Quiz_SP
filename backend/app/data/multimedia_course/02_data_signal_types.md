# Dữ liệu, tín hiệu và phân loại dữ liệu đa phương tiện

**Mục tiêu:** Phân biệt dữ liệu với tín hiệu, tín hiệu tương tự với tín hiệu số, và xếp được các loại dữ liệu đa phương tiện vào đúng nhóm tự nhiên hay nhân tạo, rời rạc hay liên tục.

## Ôn lại kiến thức cần có

- **Sóng** (Vật lý 11–12): sóng âm, sóng ánh sáng, sóng điện từ đều là dao động lan truyền trong không gian. Chúng có thể mang thông tin đi xa.
- **Đại lượng liên tục và rời rạc** (Toán). Nhiệt độ trong ngày thay đổi liên tục, có thể là 29,3 độ hay 29,31 độ. Số học sinh trong lớp là rời rạc, chỉ nhận các giá trị 0, 1, 2…
- **Hệ nhị phân.** Máy tính lưu thông tin bằng các bit 0 và 1.
- **Hai chiều không gian.** Một bức ảnh có chiều rộng và chiều cao, tức là dữ liệu hai chiều.

## Dữ liệu và tín hiệu

- **Dữ liệu** là thông tin đã được thu thập và lưu trữ dưới một dạng nào đó: số liệu, văn bản, hình ảnh, video… Dữ liệu có thể là dữ liệu thô hoặc đã được tổ chức và phân loại.
- **Tín hiệu** là một đại lượng vật lý hoặc phương tiện mang thông tin, thường dưới dạng **sóng** (âm thanh, ánh sáng, điện từ) hoặc **xung** (tín hiệu số).

Một cách nhớ: **dữ liệu là thứ ta cất giữ, còn tín hiệu là thứ ta gửi đi** trên đường truyền.

Tín hiệu có hai kiểu:

| Kiểu | Đặc điểm | Ví dụ |
| --- | --- | --- |
| **Tương tự** (analog) | Liên tục, giá trị thay đổi mượt theo thời gian | Sóng âm của tiếng nói |
| **Số** (digital) | Rời rạc, chỉ nhận một số mức nhất định | Dãy xung 0 và 1 trên dây mạng |

## Các loại dữ liệu đa phương tiện

| Loại | Mô tả |
| --- | --- |
| **Văn bản** | Tập hợp các ký tự; mỗi ký tự được biểu diễn bằng một số bit nhất định, gọi là **từ mã** |
| **Ảnh tĩnh** | Tập hợp các điểm ảnh (pixel) trong không gian hai chiều; mỗi điểm ảnh biểu diễn bằng một số bit nhất định |
| **Âm thanh** | Dữ liệu tương tự biến thiên theo thời gian |
| **Video** | Chuỗi các ảnh tĩnh nối tiếp nhau theo thời gian |
| **Animation** (hoạt ảnh) | Tập hợp các ảnh đồ họa |

Thời gian là điểm khác biệt: một cuộc gọi có thể kéo dài vài phút, một bộ phim kéo dài hàng giờ, còn một bức ảnh chỉ là một khoảnh khắc.

## Hai cách phân loại

### Tự nhiên và nhân tạo

- **Dữ liệu tự nhiên** (natural): thu nhận **trực tiếp từ thế giới thực** (chụp ảnh, ghi âm, quay phim).
- **Dữ liệu nhân tạo** (artificial): thông tin do **máy tính tạo ra** (văn bản gõ, đồ họa vẽ bằng phần mềm, hoạt ảnh).

### Rời rạc và liên tục

- **Dữ liệu rời rạc:** chỉ có các chiều về **không gian**. Ví dụ ảnh có chiều rộng và chiều cao nhưng không có thời gian.
- **Dữ liệu liên tục:** có chiều về **cả thời gian và không gian**. Ví dụ video thay đổi theo thời gian.

Bốn loại kết hợp cả hai cách phân loại theo bảng sau:

| | **Thu nhận từ thế giới thực** (tự nhiên) | **Tạo ra bởi máy tính** (nhân tạo) |
| --- | --- | --- |
| **Liên tục** | Âm thanh, Video | Animation |
| **Rời rạc** | Ảnh tĩnh | Văn bản, Đồ họa |

## Văn bản thô và văn bản có định dạng

- **Văn bản thô** (plain text): không định dạng; các ký tự ở dạng nhị phân, thường dùng **mã ASCII**; mọi ký tự cùng kiểu chữ và cùng cỡ.
- **Văn bản có định dạng** (rich text, RTF): ngoài từ mã của ký tự còn lưu **thông tin định dạng** như kích cỡ, hình dạng, kiểu chữ, màu sắc. Có nhiều chuẩn khác nhau.

Ví dụ: một tệp `.txt` chỉ chứa chữ là văn bản thô. Một tài liệu Word có chữ đậm, chữ nghiêng, đổi cỡ chữ là văn bản có định dạng.

## Những chỗ dễ nhầm

- **Nhầm dữ liệu với tín hiệu.** Dữ liệu là thứ lưu giữ; tín hiệu là dạng vật lý để truyền đi.
- **Tưởng "tự nhiên" nghĩa là nhìn thấy trong thiên nhiên.** Nó chỉ có nghĩa dữ liệu được **thu nhận từ thế giới thực** bằng thiết bị (máy ảnh, micro).
- **Xếp ảnh vào nhóm liên tục.** Ảnh tĩnh là rời rạc vì không có chiều thời gian; video mới là liên tục.
- **Nhầm hoạt ảnh với video.** Hoạt ảnh do máy tính vẽ (nhân tạo), còn video thường quay từ thực tế (tự nhiên).

## Tóm tắt

- Dữ liệu là thông tin được thu thập và lưu trữ; tín hiệu là sóng hoặc xung mang thông tin đi.
- Tín hiệu tương tự là liên tục, tín hiệu số là rời rạc.
- Năm loại dữ liệu: văn bản, ảnh tĩnh, âm thanh, video, animation.
- Phân loại theo nguồn (tự nhiên, nhân tạo) và theo chiều (rời rạc, liên tục).

## Tự kiểm tra

1. Xếp vào bốn ô của bảng phân loại: (a) bản ghi âm buổi họp, (b) ảnh chụp bằng điện thoại, (c) đoạn phim hoạt hình do máy tính tạo, (d) tệp văn bản gõ trong Notepad.
2. Vì sao ảnh tĩnh là dữ liệu rời rạc còn video là dữ liệu liên tục?
3. Tệp `.txt` và tài liệu Word có chữ đậm khác nhau như thế nào theo cách phân loại văn bản?

**Đáp án.** (1) (a) tự nhiên, liên tục; (b) tự nhiên, rời rạc; (c) nhân tạo, liên tục; (d) nhân tạo, rời rạc. (2) Ảnh chỉ có chiều không gian (rộng và cao), còn video có thêm chiều thời gian. (3) Tệp `.txt` là văn bản thô (chỉ có từ mã ký tự); tài liệu Word có chữ đậm là văn bản có định dạng (lưu thêm thông tin định dạng bên cạnh từ mã).
