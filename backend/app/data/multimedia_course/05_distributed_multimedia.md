# Hệ phân tán đa phương tiện và các ứng dụng

**Mục tiêu:** Mô tả được máy chủ, mạng và máy khách trong hệ phân tán đa phương tiện, phân biệt hệ thời gian thực với hệ truyền dữ liệu đã lưu trữ, và nêu được các yêu cầu và ứng dụng chính.

## Ôn lại kiến thức cần có

- **Mô hình năm khối** (bài trước): nguồn, bộ phát, hệ thống truyền dẫn, bộ thu, đích.
- **Máy chủ và máy khách:** máy chủ lưu trữ và cung cấp dữ liệu; máy khách là máy của người dùng yêu cầu và nhận dữ liệu.
- **Nén dữ liệu:** làm dữ liệu nhỏ lại để lưu hoặc truyền nhanh hơn.
- **Băng thông và độ trễ** (sẽ học kỹ ở các bài sau): băng thông là lượng dữ liệu truyền được mỗi giây, độ trễ là thời gian dữ liệu đi tới nơi.

## Hệ phân tán đa phương tiện là gì?

**Hệ phân tán đa phương tiện** gồm việc **truyền và phân phối dữ liệu đa phương tiện trên mạng máy tính**. Ba thành phần chính:

| Thành phần | Vai trò | Ví dụ |
| --- | --- | --- |
| **Máy chủ đa phương tiện** | Lưu trữ dữ liệu, đồng bộ dữ liệu, nén âm thanh và video; cần hiệu năng cao và ổn định | Máy chủ video của một nhà cung cấp phim |
| **Mạng đa phương tiện** | Đường truyền nối máy chủ với máy khách | Mạng điện thoại, mạng dữ liệu, mạng truyền hình |
| **Máy khách đa phương tiện** | Thiết bị người dùng nhận và trình chiếu dữ liệu | Điện thoại, máy tính, ti vi thông minh |

## Hai kiểu hệ thống truyền

| | Truyền thông **thời gian thực** | Truyền dữ liệu **đã lưu trữ** |
| --- | --- | --- |
| Dữ liệu | Thu nhận, nén và truyền **trực tiếp** | Đã được nén và lưu sẵn ở máy chủ |
| Ví dụ | Gọi video, phát trực tiếp một trận bóng đá | Xem phim hoặc bài giảng đã đăng sẵn |
| Nén | Phải nén ngay trong lúc truyền | Có thể nén ngoại tuyến từ trước, kỹ hơn, tốn nhiều thời gian hơn |
| Điều chỉnh khi truyền | Phải xử lý ngay theo điều kiện mạng | Có thể gửi từ bản đã chuẩn bị |

Sự khác biệt nằm ở **thu nhận dữ liệu** (trực tiếp hay có sẵn) và **nén dữ liệu** (trực tiếp hay ngoại tuyến). Hệ thống thời gian thực không có thời gian để nén thật kỹ vì người xem cần thấy ngay.

## Yêu cầu với ứng dụng đa phương tiện trên mạng

- **Yêu cầu về độ trễ:** thông tin phải đến đủ nhanh. Gọi thoại và họp trực tuyến rất nhạy với độ trễ, vì người nói và người nghe cần phản hồi gần như tức thì.
- **Yêu cầu về chất lượng** gồm bốn mặt nhỏ hơn:
- **Trình chiếu:** hình và tiếng hiển thị đúng.
- **Đồng bộ dữ liệu:** hình và tiếng phải khớp nhau.
- **Tính liên tục:** không bị giật hay đứng hình.
- **Chịu được mất mát:** vẫn xem được dù một vài gói tin bị mất.

## Những vấn đề của mạng dữ liệu đa phương tiện

- **Dữ liệu quá lớn so với băng thông:** video chiếm dung lượng rất lớn (bài *Văn bản, ảnh, video và âm thanh*).
- **Nhu cầu người dùng so với khả năng mạng:** người dùng muốn hình rõ nét nhưng mạng không đáp ứng nổi.
- **Nhiều người dùng tranh nhau:** các người dùng cùng chia sẻ một mạng nên nhu cầu của họ mâu thuẫn nhau.

## Thiết bị và mạng đa phương tiện

| Loại thiết bị | Ví dụ |
| --- | --- |
| **Thiết bị số** | Máy tính; thiết bị số hóa âm thanh và video |
| **Thiết bị tương tự** | Máy quay phim, micro, loa, máy nghe nhạc |
| **Thiết bị đồng bộ** | Thiết bị hỗ trợ đồng bộ về thời gian |
| **Thiết bị tương tác** | Chuột, bàn phím |

Các mạng có thể truyền đa phương tiện:

| Loại mạng | Đặc điểm |
| --- | --- |
| **Mạng thoại** (PSTN) | Thiết kế cho thoại, mở rộng cho ứng dụng đa phương tiện với chất lượng thấp |
| **Mạng dữ liệu** | Thiết kế cho dịch vụ đơn giản như email, truyền tệp, nhưng có thể dùng cho đa phương tiện |
| **Mạng truyền hình** | Truyền hình |
| **Mạng đa dịch vụ chất lượng cao** | Chở nhiều dịch vụ khác nhau |

## Các nhóm ứng dụng đa phương tiện

| Nhóm | Ví dụ |
| --- | --- |
| **Hệ thông tin đa phương tiện** | Cơ sở dữ liệu đa phương tiện, sách điện tử, hệ chuyên gia |
| **Hệ truyền thông đa phương tiện** | VoIP, hội nghị truyền hình, IPTV, làm việc cộng tác từ xa |
| **Hệ giải trí đa phương tiện** | Trò chơi, trò chơi 3D, thiết kế đa phương tiện, mạng nhiều người chơi |
| **Hệ giáo dục đa phương tiện** | Sách điện tử, học trực tuyến, học liệu linh hoạt, mô phỏng giảng dạy |
| **Hệ kinh doanh đa phương tiện** | Thương mại điện tử, mua sắm trong thực tế ảo |

## Những chỗ dễ nhầm

- **Nhầm hệ thời gian thực với hệ đã lưu trữ.** Gọi video là thời gian thực; xem một video đăng sẵn là đã lưu trữ.
- **Nghĩ chất lượng chỉ là độ nét.** Còn đồng bộ hình và tiếng, tính liên tục và khả năng chịu mất gói.
- **Cho rằng mạng nào cũng truyền được đa phương tiện tốt như nhau.** Mạng thoại cho chất lượng thấp; mạng đa dịch vụ chất lượng cao mới đáp ứng tốt.

## Tóm tắt

- Hệ phân tán đa phương tiện gồm máy chủ, mạng và máy khách.
- Hệ thời gian thực thu nhận và nén trực tiếp; hệ đã lưu trữ nén sẵn ngoại tuyến.
- Yêu cầu chính: độ trễ, chất lượng (trình chiếu, đồng bộ, liên tục, chịu mất mát).
- Có năm nhóm ứng dụng: thông tin, truyền thông, giải trí, giáo dục, kinh doanh.

## Tự kiểm tra

1. Một buổi livestream bán hàng thuộc kiểu hệ thống nào và vì sao?
2. Xem lại một bài giảng đã đăng sẵn trên website của trường thuộc kiểu nào?
3. Một cuộc gọi video bị hình chuyển động nhưng tiếng nói chậm hơn miệng người nói. Yêu cầu nào đang bị vi phạm?

**Đáp án.** (1) Thời gian thực, vì hình và tiếng được thu nhận, nén và truyền trực tiếp tới người xem. (2) Truyền dữ liệu đã lưu trữ, vì video được nén và lưu sẵn trên máy chủ. (3) Yêu cầu đồng bộ dữ liệu (hình và tiếng phải khớp nhau).
