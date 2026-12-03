# CSMA/CA: cách Wi-Fi tránh va chạm khi dùng chung một kênh

**Mục tiêu:** Kể lại được một lần gửi dữ liệu trên Wi-Fi qua các bước nghe kênh, chờ ngẫu nhiên, RTS/CTS, DATA, ACK; giải thích vì sao Wi-Fi chọn *tránh* va chạm thay vì *phát hiện* va chạm.

## Ôn lại kiến thức cần có

- **Sóng chồng lên nhau.** Hai âm thanh hay hai sóng vô tuyến phát cùng lúc ở cùng chỗ sẽ trộn vào nhau, và bên nhận không tách lại được. Đó là điều ta gọi là **va chạm** (collision). Môi trường truyền dùng chung như không khí (sóng Wi-Fi) hay một sợi dây chung đều có nguy cơ này.
- **Khung (frame).** Dữ liệu trên mạng được chia thành các gói nhỏ gọi là khung, mỗi khung mang địa chỉ MAC nguồn và đích.
- **Xác nhận (ACK).** Máy nhận gửi lại một thông báo ngắn "tôi đã nhận được" để máy gửi yên tâm.
- **Số ngẫu nhiên.** Chọn một số ngẫu nhiên từ 0 đến 15 nghĩa là mỗi số đều có cơ hội như nhau. Hai người cùng chọn thì hiếm khi trùng nhau (xác suất trùng là $1/16$).
- **Đơn vị thời gian.** Mạng dùng micro giây (µs): $1\ \mu s = 10^{-6}$ giây, tức một phần triệu giây.

## Hình dung một phòng họp không có chủ tọa

Nhiều người ngồi chung một phòng. Ai cũng có thể nói, nhưng nếu hai người nói cùng lúc thì chẳng ai nghe rõ ai. Vì vậy mọi người ngầm thống nhất bốn quy tắc:

1. Trước khi nói, **nghe xem có ai đang nói không**.
2. Nếu phòng đang im lặng thì mới nói. Nếu có người đang nói thì chờ, và chờ thêm một chút ngẫu nhiên để khỏi cùng bật lên một lúc.
3. Nói xong thì **chờ người kia đáp "nghe rõ rồi"**.
4. Không nghe thấy lời đáp thì nói lại.

Các thiết bị Wi-Fi dùng chung một kênh sóng vô tuyến cũng làm đúng như vậy. Quy tắc đó có tên là **CSMA/CA** (Carrier Sense Multiple Access with Collision Avoidance): nghe kênh, nhiều máy dùng chung, và tránh va chạm.

## Vì sao không dùng cách của Ethernet?

Mạng Ethernet cổ điển (nhiều máy dùng chung một dây) dùng **CSMA/CD**: vừa gửi vừa nghe, thấy va chạm thì dừng ngay rồi gửi lại. Với sóng vô tuyến, cách này khó làm vì hai lý do:

- **Máy đang phát không nghe được người khác.** Tín hiệu của chính nó mạnh hơn rất nhiều so với tín hiệu từ xa tới, giống như bạn đang hét thì không nghe được tiếng thì thầm.
- **Có thể có trạm ẩn.** Hai máy ở hai phía của một máy thu có thể không nghe được nhau, nhưng cả hai cùng nói tới máy thu đó và gây va chạm ở đó.

| | CSMA/CD (Ethernet cổ điển) | CSMA/CA (Wi-Fi) |
| --- | --- | --- |
| Môi trường | Dây dẫn | Sóng vô tuyến |
| Cách xử lý va chạm | **Phát hiện** khi đang gửi rồi dừng | **Tránh** trước khi gửi |
| Biết gửi thành công bằng cách nào | Không thấy va chạm | Nhận được **ACK** từ máy thu |

## Một lần gửi dữ liệu, từng bước

1. **Nghe kênh.** Máy có dữ liệu kiểm tra kênh có rảnh không. Nếu kênh rảnh đủ lâu (một khoảng chờ gọi là DIFS), máy gửi luôn.
2. **Chờ ngẫu nhiên (backoff).** Nếu kênh đang bận, máy đợi kênh rảnh rồi bốc một con số ngẫu nhiên và đếm lùi. Bộ đếm chỉ giảm khi kênh rảnh; nghe thấy kênh bận thì tạm dừng đếm. Mỗi máy bốc số khác nhau nên hiếm khi hai máy bắt đầu cùng lúc.
3. **RTS/CTS (không bắt buộc).** Máy gửi hỏi trước bằng khung **RTS** (Request To Send, "tôi muốn gửi"). Máy thu trả lời bằng **CTS** (Clear To Send, "được, kênh dành cho bạn").
4. **Gửi DATA.** Máy gửi truyền khung dữ liệu.
5. **Chờ ACK.** Máy thu kiểm tra khung. Nếu nhận **đúng** thì gửi **ACK** (xác nhận). Không thấy ACK sau một thời gian chờ thì máy gửi coi như lần gửi thất bại, tăng gấp đôi khoảng chờ ngẫu nhiên rồi thử lại.

## RTS/CTS giải quyết trạm ẩn như thế nào?

Giả sử máy A và máy C cùng ở trong vùng phủ sóng của máy B, nhưng A và C ở xa nhau nên **không nghe được nhau**. Nếu cả hai cùng gửi cho B thì dữ liệu va chạm tại B, trong khi A và C đều tưởng kênh đang rảnh.

```text
A (muốn gửi)          B (máy thu)           C (không nghe được A)
   |------ RTS ------->|                     (C không nghe thấy RTS)
   |<----- CTS --------|------ CTS --------> C nghe CTS: biết kênh sắp bận, đặt NAV
   |------ DATA ------>|                     C vẫn im lặng
   |<----- ACK --------|                     hết NAV, C được cạnh tranh lại
```

Mỗi khung RTS, CTS và DATA có trường **Duration** cho biết kênh sẽ bị chiếm trong bao lâu. Máy nào nghe được khung đó sẽ ghi thời gian vào một đồng hồ ảo gọi là **NAV** (Network Allocation Vector) và **không gửi cho tới khi NAV về 0**. Nhờ vậy C dù không nghe được A vẫn biết đứng ngoài nhờ nghe được CTS của B.

RTS/CTS tốn thêm thời gian cho mỗi lần gửi, nên thường chỉ dùng cho khung dài hoặc khi mạng có nhiều trạm ẩn. Khung ngắn thường được gửi thẳng.

## Thứ tự ưu tiên: các khoảng IFS

**IFS** (InterFrame Space) là khoảng chờ giữa hai khung. Khoảng chờ càng ngắn thì càng được đi trước.

| Khoảng chờ | Dùng cho | Ý nghĩa |
| --- | --- | --- |
| **SIFS** (ngắn nhất) | ACK, CTS và các phản hồi đang trong một lần trao đổi | Được đi trước mọi máy đang cạnh tranh |
| **PIFS** | Chế độ điều phối có kiểm soát (PCF), ít gặp ngày nay | Ưu tiên cao hơn DIFS |
| **DIFS** | Gửi khung dữ liệu thông thường | Cạnh tranh bình thường |
| **EIFS** (dài nhất) | Sau khi nhận một khung bị lỗi | Chờ lâu hơn để không chen vào lần trao đổi đang diễn ra |

Thứ tự cần nhớ là SIFS < PIFS < DIFS < EIFS. Giá trị bằng micro giây phụ thuộc từng chuẩn (ví dụ 802.11a có SIFS = 16 µs và DIFS = 34 µs), nên không cần học thuộc con số.

Nhờ SIFS ngắn nhất, sau khi A gửi xong DATA thì ACK của B luôn đi trước mọi máy đang chờ cạnh tranh. Vì thế không ai chen ngang vào giữa một lần trao đổi.

## Ba loại khung 802.11

- **Management:** quản lý kết nối (tìm mạng, kết nối, ngắt kết nối).
- **Control:** điều khiển việc truyền, gồm RTS, CTS và ACK.
- **Data:** mang dữ liệu thật của người dùng.

## Những chỗ dễ nhầm

- **Khung lỗi thì không có ACK.** ACK chỉ gửi khi máy thu nhận khung hợp lệ. Khung bị lỗi hoặc ACK bị mất đều khiến máy gửi phải gửi lại.
- **CSMA/CA không loại bỏ hoàn toàn va chạm.** Nó chỉ làm va chạm hiếm đi. Nếu hai máy tình cờ bốc cùng số thì vẫn va chạm, và khi đó ACK không về nên cả hai tăng khoảng chờ rồi thử lại.
- **Không nhận được CTS thì chưa được gửi DATA.** Máy gửi coi RTS đã thất bại, chờ ngẫu nhiên rồi gửi lại RTS.

## Tóm tắt

- Wi-Fi dùng chung một kênh nên phải có luật: nghe trước, chờ ngẫu nhiên, gửi, chờ ACK.
- Vô tuyến khó vừa gửi vừa nghe, nên Wi-Fi **tránh** va chạm (CSMA/CA) chứ không **phát hiện** va chạm (CSMA/CD).
- RTS/CTS cùng NAV giúp các máy không nghe được nhau vẫn biết kênh đang bận.
- ACK là cách duy nhất để máy gửi biết lần gửi đã thành công.

## Tự kiểm tra

1. Máy C gửi RTS tới B nhưng không nhận được CTS. C có nên gửi DATA ngay không? Vì sao?
2. Nếu B nhận DATA bị lỗi thì B có gửi ACK không? Máy gửi sẽ làm gì?
3. Máy D nghe được CTS của B nhưng không nghe được RTS của A. Vì sao D vẫn không gây va chạm?

**Đáp án.** (1) Không. Không có CTS nghĩa là RTS chưa thành công, nên C phải chờ ngẫu nhiên rồi gửi lại RTS. (2) Không, vì ACK chỉ gửi khi nhận đúng. Máy gửi hết thời gian chờ ACK nên tăng khoảng chờ và gửi lại. (3) CTS có trường Duration, D đặt NAV theo đó và im lặng cho tới khi lần trao đổi kết thúc.

*Tài liệu: slide K74 số 3, trang 16–47.*
