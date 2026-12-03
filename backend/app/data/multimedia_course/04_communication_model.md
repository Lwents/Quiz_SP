# Mô hình truyền dữ liệu đơn giản và nhiệm vụ của truyền thông

**Mục tiêu:** Mô tả được năm khối của một hệ thống truyền thông, chỉ ra từng khối trong một ví dụ cụ thể và kể được các nhiệm vụ chính của truyền thông.

## Ôn lại kiến thức cần có

- **Dữ liệu và tín hiệu** (bài trước): dữ liệu là thứ được lưu giữ, tín hiệu là dạng vật lý (sóng, xung) mang thông tin đi.
- **Mã hóa:** đổi thông tin sang một dạng khác theo quy ước (chữ thành dãy bit, tiếng nói thành tín hiệu điện).
- **Môi trường truyền:** dây đồng, cáp quang, sóng vô tuyến, không khí… là nơi tín hiệu đi qua.
- **Mạng máy tính** nối nhiều thiết bị để chúng trao đổi dữ liệu với nhau.

## Hình dung bằng một cuộc gọi điện thoại

Khi bạn gọi cho một người bạn, giọng nói của bạn phải đi qua nhiều bước mới tới tai họ. Truyền thông dữ liệu đơn giản có năm khối nối tiếp nhau:

```text
Nguồn  →  Bộ phát  →  Hệ thống truyền dẫn  →  Bộ thu  →  Đích
(Source)  (Transmitter)  (Transmission System)  (Receiver)  (Destination)
```

| Khối | Làm gì | Ví dụ: gọi điện thoại |
| --- | --- | --- |
| **Nguồn** (source) | Nơi khởi phát thông tin; thông tin có thể thu nhận tự nhiên hoặc do máy tạo ra | Bạn nói vào điện thoại |
| **Bộ phát** (transmitter) | Chuyển đổi và mã hóa dữ liệu thành tín hiệu điện từ để truyền đi | Điện thoại của bạn biến giọng nói thành tín hiệu |
| **Hệ thống truyền dẫn** | Đường truyền hoặc mạng máy tính nối thiết bị nguồn với thiết bị đích | Mạng viễn thông |
| **Bộ thu** (receiver) | Chuyển tín hiệu điện từ thành dạng dữ liệu có nghĩa với thiết bị đích | Điện thoại của bạn bè nhận tín hiệu |
| **Đích** (destination) | Thiết bị nhận dữ liệu từ bộ thu | Loa của điện thoại phát giọng nói cho bạn bè nghe |

Trong slide, khối bộ phát được ghi là "bộ điều khiển". Hãy hiểu đó là thiết bị phát có nhiệm vụ biến đổi và mã hóa dữ liệu thành tín hiệu truyền đi.

## Ví dụ thứ hai: gửi email

| Khối | Trong ví dụ gửi email |
| --- | --- |
| Nguồn | Người soạn thư trên máy tính |
| Bộ phát | Card mạng mã hóa dữ liệu thành tín hiệu |
| Hệ thống truyền dẫn | Dây mạng, Internet |
| Bộ thu | Card mạng của máy nhận |
| Đích | Máy tính của người nhận, hiển thị thư |

Điều đáng nhớ: dữ liệu đổi dạng ở bộ phát (thành tín hiệu) và đổi ngược lại ở bộ thu (thành dữ liệu có nghĩa).

## Nhiệm vụ của truyền thông

Để một hệ thống truyền thông hoạt động, nó phải làm nhiều việc chứ không chỉ gửi bit đi. Slide liệt kê mười hai nhiệm vụ, tạm chia thành ba nhóm:

| Nhóm | Nhiệm vụ |
| --- | --- |
| **Tạo kết nối và tín hiệu** | Tận dụng hệ thống truyền thông; tạo ra giao tiếp, kết nối; tạo ra tín hiệu; đồng bộ hóa |
| **Quản lý trao đổi** | Quản lý trao đổi thông tin; xác định và sửa lỗi; điều khiển dòng; đánh địa chỉ |
| **Vận hành mạng** | Định tuyến; khôi phục trạng thái; an toàn an ninh mạng; quản lý mạng máy tính |

Một số ý nghĩa dễ hiểu:

- **Đồng bộ hóa:** bên gửi và bên nhận phải thống nhất về thời điểm bắt đầu và nhịp của tín hiệu.
- **Xác định và sửa lỗi:** phát hiện bit bị nhiễu làm sai và sửa hoặc yêu cầu gửi lại.
- **Điều khiển dòng:** không để bên gửi phát nhanh hơn khả năng bên nhận.
- **Đánh địa chỉ và định tuyến:** biết gửi tới ai và đi theo đường nào.
- **Khôi phục trạng thái:** quay lại hoạt động đúng khi có sự cố.

## Những chỗ dễ nhầm

- **Nhầm vai trò bộ phát và bộ thu.** Bộ phát đổi dữ liệu thành tín hiệu; bộ thu đổi tín hiệu về dữ liệu.
- **Nghĩ truyền thông chỉ là đường truyền.** Đường truyền chỉ là một khối; còn đồng bộ, sửa lỗi, địa chỉ… cũng là nhiệm vụ.
- **Coi người dùng luôn là "nguồn" và "đích".** Nguồn và đích là thiết bị hay điểm đầu cuối trong mô hình; người dùng chỉ là một phần.

## Tóm tắt

- Mô hình năm khối: nguồn, bộ phát, hệ thống truyền dẫn, bộ thu, đích.
- Bộ phát đổi dữ liệu thành tín hiệu, bộ thu đổi lại.
- Truyền thông còn phải lo đồng bộ, sửa lỗi, điều khiển dòng, địa chỉ, định tuyến, an toàn và quản lý mạng.

## Tự kiểm tra

1. Trong cuộc gọi video qua mạng, hãy chỉ ra khối nào là hệ thống truyền dẫn.
2. Khối nào có nhiệm vụ đổi tín hiệu về dữ liệu có nghĩa với thiết bị đích?
3. Vì sao cần nhiệm vụ "điều khiển dòng"?

**Đáp án.** (1) Mạng Internet (cùng các đường truyền và thiết bị trung gian nối hai máy). (2) Bộ thu. (3) Để bên gửi không phát nhanh hơn khả năng tiếp nhận của bên nhận; nếu không, dữ liệu sẽ tràn bộ nhớ và bị mất.
