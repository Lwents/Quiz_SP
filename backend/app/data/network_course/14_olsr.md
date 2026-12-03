# OLSR và nút chuyển tiếp MPR

**Mục tiêu:** Giải thích vì sao OLSR là giao thức proactive, và vì sao MPR làm giảm số nút phải phát lại thông điệp quảng bá.

## Ôn lại kiến thức cần có

- **Proactive** là giao thức duy trì thông tin tuyến sẵn, kể cả khi chưa có dữ liệu cần gửi (bài *Định tuyến MANET: biết đường sẵn hay tìm khi cần?*).
- **Link State** (trạng thái liên kết) là cách tính đường: mỗi nút biết các liên kết trong mạng, dựng bản đồ rồi tự tính đường bằng thuật toán như Dijkstra (bài *Tìm đường: Dijkstra, Bellman–Ford và BGP*).
- **Hàng xóm:** nút nghe được trực tiếp nút khác. Hàng xóm 1 hop là liên lạc thẳng; hàng xóm 2 hop phải đi qua một nút trung gian.
- **Tập hợp và phủ.** Một tập nút "phủ" một nhóm nút khác nếu mỗi nút trong nhóm đều là hàng xóm của ít nhất một nút trong tập.
- **Quảng bá (broadcast):** một nút phát một tin và các hàng xóm có thể phát lại tiếp, nên tin lan khắp mạng.

## OLSR là gì?

**OLSR** (*Optimized Link State Routing*) thuộc nhóm định tuyến **chủ động**. Các nút duy trì thông tin về các liên kết trong mạng để có thể tính tuyến ngay khi cần gửi. Chữ "Optimized" (tối ưu) nằm ở cách giảm lượng bản tin quảng bá, bằng ý tưởng MPR.

## Vấn đề: ai cũng phát lại thì quá nhiều

Nếu mọi nút đều phát lại mọi bản tin quảng bá, cùng một tin sẽ xuất hiện nhiều lần, làm kênh vô tuyến bận và tiêu tốn pin. Cần một cách để **chỉ một vài nút** phát lại mà tin vẫn tới được mọi nơi.

## Ý tưởng MPR

Mỗi nút chọn một tập **hàng xóm 1 hop** làm **Multipoint Relay (MPR)**, sao cho các MPR này **phủ được mọi nút cách mình 2 hop**. Chỉ những hàng xóm được chọn mới phát lại một số thông tin điều khiển của nút đó.

**Ví dụ.** Nút A có 6 hàng xóm 1 hop là B, C, D, E, F, G và có 5 nút cách 2 hop là P, Q, R, S, T. Mỗi hàng xóm nghe được những nút 2 hop sau:

| Hàng xóm 1 hop | Nghe được các nút 2 hop |
| --- | --- |
| B | P, Q, R |
| C | R, S, T |
| D | P |
| E | không có nút nào |
| F | S |
| G | Q |

Chọn B trước vì B phủ được nhiều nút nhất (P, Q, R). Còn thiếu S và T, và C phủ được cả S và T, nên chọn thêm C. Vậy **MPR của A là {B, C}**: hai nút này đã phủ đủ P, Q, R, S, T. Thay vì cả 6 nút phát lại, chỉ 2 nút phát, giảm được $6 - 2 = 4$ bản sao thừa.

## Phân biệt các khái niệm

- **Hàng xóm 1 hop:** nút liên lạc trực tiếp với mình.
- **Hàng xóm 2 hop:** nút đạt tới thông qua một hàng xóm 1 hop.
- **Liên kết đối xứng:** liên kết **hai chiều** đã được xác nhận. Nghe được một chiều thì chưa đủ để kết luận cả hai chiều đều hoạt động.

Các nút biết hàng xóm của mình nhờ gửi tin **HELLO** có kèm danh sách hàng xóm mà nó đã nghe thấy. A nghe được B, và danh sách trong HELLO của B có tên A, thì A biết liên kết A–B là hai chiều. Thông tin về các liên kết còn được lan ra toàn mạng bằng bản tin điều khiển topo, chỉ do các MPR phát lại.

## Chống lặp trong gói điều khiển

Slide giới thiệu các trường:

- **TTL:** giới hạn số chặng mà một tin được phép đi.
- **Sequence number:** dấu nhận diện gói/thông điệp.
- **Validity time:** thời hạn thông tin còn giá trị.

Nút có thể ghi các thông điệp đã xử lý vào một tập gọi là **duplicate set**. Nếu cùng thông điệp quay lại thì nó không phát lại vô hạn. Đây là lớp bảo vệ khác với MPR: **MPR giảm số nút phát, còn dấu nhận diện ngăn việc xử lý lặp**.

## So với AODV

| | OLSR (proactive) | AODV (reactive) |
| --- | --- | --- |
| Khi nào có tuyến | Có sẵn từ trước | Chỉ tìm khi cần |
| Gửi lúc cần | Nhanh | Gói đầu tiên có độ trễ khám phá tuyến |
| Chi phí | Thông điệp định kỳ, kể cả lúc nhàn | Tiết kiệm lúc nhàn |

## Những chỗ dễ nhầm

- **MPR không phải là nút "xịn hơn".** Đó là nút được một nút khác chọn để phát lại giúp.
- **MPR do từng nút tự chọn** theo vị trí hàng xóm của riêng mình, nên mỗi nút có tập MPR riêng.
- **Nghe được một chiều chưa phải hàng xóm đối xứng.** Phải có xác nhận hai chiều.

## Tóm tắt

- OLSR chủ động duy trì trạng thái liên kết, nên có tuyến sẵn nhưng phải tốn thông điệp định kỳ.
- MPR là tập hàng xóm 1 hop phủ hết các nút 2 hop; chỉ MPR phát lại, nên giảm số bản sao.
- TTL, sequence number và validity time cùng duplicate set ngăn xử lý lặp.

## Tự kiểm tra

1. Vì sao nút nghe được một chiều chưa chắc là hàng xóm đối xứng?
2. Nếu một bản tin OLSR quay lại nút đã xử lý nó, những trường hay cấu trúc nào giúp nút không phát lại mãi?
3. Nút X có hàng xóm 1 hop là U, V, W; nút 2 hop là M, N, O. U nghe được M, N; V nghe được N, O; W nghe được M. Chọn MPR nhỏ nhất.

**Đáp án.** (1) Vì có thể nút kia nghe được ta nhưng ta không nghe được nút kia (hoặc ngược lại, ví dụ do công suất phát khác nhau), nên liên kết chỉ hoạt động một chiều. Cần xác nhận cả hai chiều. (2) Sequence number cùng duplicate set: nút nhận ra đã xử lý tin này rồi nên không phát lại; TTL và validity time giới hạn thêm. (3) Chỉ V nghe được O nên V **bắt buộc** phải là MPR; V phủ N và O. Còn thiếu M, mà cả U lẫn W đều phủ được M, nên chọn thêm một trong hai. Vậy MPR nhỏ nhất có 2 nút: {V, U} hoặc {V, W}. Không có nút nào đơn lẻ phủ đủ cả ba nút 2 hop.

*Đọc slide K74 số 6, trang 31–42.*
