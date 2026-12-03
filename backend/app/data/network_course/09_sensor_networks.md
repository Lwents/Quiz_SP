# Mạng cảm biến không dây và 802.15.4

**Mục tiêu:** Vẽ được đường đi "cảm biến → nút trung gian → gateway → người dùng" và giải thích vì sao mạng cảm biến phải ưu tiên tiết kiệm pin.

## Ôn lại kiến thức cần có

- **Năng lượng = công suất × thời gian** (Vật lý). Thiết bị tiêu thụ điện càng lớn và chạy càng lâu thì càng tốn năng lượng.
- **Dung lượng pin** thường ghi bằng mAh (miliampe-giờ). Pin 2000 mAh có thể cấp dòng 2000 mA trong 1 giờ, hoặc 20 mA trong 100 giờ.
- **Tỉ lệ phần trăm.** Nếu một nút thức 1% thời gian thì 99% thời gian còn lại nó ngủ.
- **Đa chặng (multi-hop):** gói tin đi qua nhiều nút trung gian mới tới đích, mỗi chặng gọi là một hop.

## Cảm biến và mạng cảm biến

**Cảm biến** biến một đại lượng của môi trường thành dữ liệu: nhiệt độ, độ ẩm, ánh sáng, chuyển động hoặc nhịp tim.

Một **mạng cảm biến không dây (WSN)** gồm nhiều **nút**, mỗi nút có cảm biến, một bộ xử lý nhỏ và phần vô tuyến. Các nút gửi dữ liệu trực tiếp hoặc qua các nút trung gian tới **sink/gateway**, nơi dữ liệu tiếp tục đi tới ứng dụng giám sát.

```text
cảm biến ──> nút trung gian ──> gateway ──> ứng dụng / người dùng
  (đo)         (chuyển tiếp)     (cửa ra mạng)    (hiển thị, cảnh báo)
```

## Ví dụ dễ hình dung

Trong nhà kính, mỗi nút đo nhiệt độ và độ ẩm rồi gửi kết quả định kỳ. Nút ở xa gateway chuyển dữ liệu qua nút gần hơn. Ứng dụng nhận số đo và có thể bật quạt hoặc gửi cảnh báo. Mỗi nút phải vừa **đo**, vừa **truyền**, đôi khi còn **chuyển tiếp** dữ liệu của nút khác.

## Vì sao 802.15.4 phù hợp?

Slide giới thiệu **IEEE 802.15.4** ở tầng vật lý và MAC cho thiết bị **công suất thấp, tốc độ dữ liệu thấp, gói nhỏ**. Đó là lựa chọn hợp với thông tin như "nhiệt độ 29°C", thay vì video liên tục. **ZigBee** được nhắc như một hệ dùng 802.15.4 cho các thiết bị IoT. Đừng đồng nhất mọi WSN với ZigBee: slide cũng liệt kê các kết nối khác tùy bài toán.

## Bốn khó khăn quan trọng

- **Pin ít:** phát sóng liên tục làm pin mau hết. Cho nút **ngủ** và đánh thức theo lịch giúp tiết kiệm.
- **Phần cứng nhỏ:** RAM và CPU hạn chế, nên phần mềm và giao thức phải gọn.
- **Liên kết không ổn định:** vật cản và thiết bị khác có thể làm mất gói.
- **Định tuyến đa chặng:** nút gần gateway phải chuyển tiếp nhiều dữ liệu của các nút phía sau, nên hao pin nhanh hơn.

## Tính thử: chế độ ngủ tiết kiệm bao nhiêu?

Giả sử (các số này chỉ để minh họa) pin 2000 mAh, nút tiêu thụ 20 mA khi thức và 0,01 mA khi ngủ.

- **Luôn thức:** dùng 20 mA liên tục, nên pin chạy được $2000 / 20 = 100$ giờ, chưa đến 5 ngày.
- **Thức 1% thời gian, ngủ 99%:** dòng điện trung bình là $0{,}01 \times 20 + 0{,}99 \times 0{,}01 \approx 0{,}21$ mA. Pin chạy được khoảng $2000 / 0{,}21 \approx 9\,500$ giờ, tức khoảng **13 tháng**.

Chỉ cần ngủ phần lớn thời gian là tuổi thọ pin tăng khoảng 100 lần. Đó là lý do mạng cảm biến thiết kế quanh việc tiết kiệm năng lượng. Một cảm biến chỉ gửi nhiệt độ mỗi 10 phút thì hầu như cả ngày chỉ cần ngủ.

## Truyền năng lượng không dây

Slide còn giới thiệu **truyền năng lượng không dây**: ở gần dùng ghép từ (như sạc không dây), ở xa dùng sóng điện từ. Đây là hướng bổ sung nguồn năng lượng cho nút. Nó **không thay thế** việc thiết kế giao thức tiết kiệm điện.

## Những chỗ dễ nhầm

- **WSN không phải lúc nào cũng là ZigBee.** ZigBee chỉ là một hệ dùng 802.15.4.
- **802.15.4 không dành cho video hay tải tệp lớn.** Nó dành cho gói nhỏ, tốc độ thấp.
- **Nút gần gateway không "nhàn".** Chúng gánh dữ liệu của cả mạng phía sau nên thường hết pin trước.

## Tóm tắt

- WSN gồm các nút đo, chuyển tiếp và một gateway đưa dữ liệu ra ứng dụng.
- 802.15.4 (và ZigBee) hợp với dữ liệu nhỏ, công suất thấp.
- Khó khăn chính: pin ít, phần cứng nhỏ, liên kết không ổn định, định tuyến đa chặng.
- Cho nút ngủ là cách tiết kiệm pin hiệu quả nhất.

## Tự kiểm tra

1. Một cảm biến chỉ gửi nhiệt độ mỗi 10 phút. Vì sao dùng kết nối công suất thấp và chế độ ngủ hợp lý hơn giữ Wi-Fi truyền liên tục?
2. Nút nào trong mạng đa chặng có nguy cơ hết pin sớm nhất?
3. Một nút tiêu thụ 10 mA khi thức và gần như 0 khi ngủ. Nếu thức 10% thời gian, dòng trung bình xấp xỉ bao nhiêu?

**Đáp án.** (1) Dữ liệu rất ít và thưa, nên không cần băng thông lớn; công suất thấp và ngủ giúp pin sống lâu, còn Wi-Fi truyền liên tục sẽ làm pin cạn nhanh. (2) Nút gần gateway, vì phải chuyển tiếp dữ liệu của các nút phía sau nên truyền nhiều nhất. (3) Khoảng $0{,}1 \times 10 = 1$ mA, tức giảm 10 lần so với luôn thức.

*Đọc slide K74 số 4, trang 1–18.*
