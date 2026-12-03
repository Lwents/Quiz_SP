# Định tuyến MANET: biết đường sẵn hay tìm khi cần?

**Mục tiêu:** Chọn được giữa giao thức proactive và reactive theo tình huống, và hiểu sự đánh đổi giữa lưu lượng điều khiển với thời gian chờ tìm đường.

## Ôn lại kiến thức cần có

- **Bảng định tuyến** là bảng mỗi nút lưu để biết "muốn tới đích D thì gửi gói cho **nút kế tiếp** (next hop) nào".
- **Thông điệp điều khiển và gói dữ liệu.** Dữ liệu là thứ người dùng cần gửi. Thông điệp điều khiển là những tin phụ mà giao thức dùng để duy trì bảng định tuyến. Thông điệp điều khiển càng nhiều thì càng tốn băng thông và pin.
- **MANET** là mạng tùy biến, các nút di chuyển và tự chuyển tiếp cho nhau (bài trước). Vì nút di chuyển, đường đi thay đổi liên tục.
- **Quảng bá (broadcast/flooding):** một nút gửi một thông điệp cho mọi hàng xóm, và các hàng xóm lại phát tiếp, nên tin lan khắp mạng.
- **Đánh đổi (trade-off):** được lợi ở một mặt thì phải trả giá ở mặt khác.

## Bài toán: tuyến đường cứ hỏng liên tục

Trong MANET, nút A đang có tuyến tới D, nhưng một nút trung gian di chuyển đi thì tuyến đó không còn dùng được. Giao thức định tuyến cần **phát hiện** và **cập nhật** sự thay đổi này. Có hai triết lý trái ngược nhau: **chuẩn bị trước** hay **hỏi khi cần**.

## Proactive: chuẩn bị trước

Giao thức **proactive** duy trì thông tin tuyến thường xuyên, kể cả lúc chưa có dữ liệu cần gửi. Giống như bạn học thuộc bản đồ cả thành phố trước khi đi. Khi A muốn liên lạc với D, đường đi thường đã có trong bảng, nên gửi được ngay.

Đổi lại, mạng phải trao đổi thông điệp điều khiển định kỳ, tiêu tốn băng thông và pin ngay cả khi không ai gửi gì. Slide lấy **OLSR** làm ví dụ.

## Reactive: hỏi khi cần

Giao thức **reactive** chỉ phát sinh thủ tục tìm đường khi có nhu cầu gửi mà chưa biết tuyến. Giống như bạn chỉ hỏi đường khi cần đi đâu đó. Lúc nhàn rỗi, nó gần như không phải duy trì gì, nhưng gói dữ liệu đầu tiên có thể phải chờ khám phá tuyến. Slide lấy **AODV** làm ví dụ. Một số thiết kế còn kết hợp hai cách theo vùng hoặc theo mức độ hoạt động.

## So sánh bằng con số minh họa

Giả sử (số liệu chỉ để minh họa) mạng có 100 nút. Proactive: mỗi nút gửi 1 thông điệp điều khiển mỗi 5 giây. Reactive: mỗi lần tìm đường, thông điệp hỏi đường lan khắp mạng, khoảng 100 lần phát (mỗi nút phát lại một lần).

| Tình huống | Proactive | Reactive |
| --- | --- | --- |
| Thông điệp nền khi mạng nhàn rỗi | $100 / 5 = 20$ tin mỗi giây, đều đặn dù không ai gửi dữ liệu | Gần như 0 |
| 5 nút gửi vị trí mỗi phút (mỗi lần phải tìm đường) | Vẫn 20 tin mỗi giây, tức 1200 tin mỗi phút | $5 \times 100 = 500$ lần phát mỗi phút |
| Cả 100 nút liên tục gửi (mỗi lần phải tìm đường) | Vẫn 1200 tin mỗi phút | $100 \times 100 = 10\,000$ lần phát mỗi phút |
| Độ trễ gói đầu tiên | Thấp, đường có sẵn | Cao hơn, phải chờ tìm đường |

Nhìn bảng thấy: khi **ít nút gửi**, reactive tiết kiệm hơn nhiều. Khi **hầu hết nút đều gửi liên tục**, chi phí tìm đường của reactive vượt xa chi phí duy trì của proactive.

## Chọn theo tình huống

| Tình huống | Cách có thể hợp lý hơn | Vì sao |
| --- | --- | --- |
| Các nút liên lạc thường xuyên, cần gửi ngay | Proactive | Đã chuẩn bị thông tin tuyến |
| Ít cuộc truyền, nhiều nút dùng pin | Reactive | Tránh cập nhật tuyến liên tục khi không dùng |
| Topo thay đổi rất nhanh | Cần đánh giá thực nghiệm | Cả chi phí cập nhật lẫn tìm lại đường đều có thể cao |

Đây là **đánh đổi**, không có giao thức nào luôn tốt nhất. Khi so sánh, hãy hỏi: tốc độ thay đổi topo, tần suất gửi dữ liệu, số nút, băng thông, pin và mức độ chấp nhận độ trễ.

## Những chỗ dễ nhầm

- **Reactive không có nghĩa là "luôn tiết kiệm".** Khi nhiều nút cùng gửi, việc tìm đường lặp lại có thể tốn hơn proactive.
- **Proactive không có nghĩa là "luôn nhanh hơn".** Nó nhanh lúc gửi nhưng tốn tài nguyên liên tục, và tuyến vẫn có thể lỗi thời khi topo đổi nhanh.
- **Không có giao thức "tốt nhất".** Câu trả lời đúng luôn bắt đầu bằng "tùy tình huống".

## Tóm tắt

- Proactive: duy trì tuyến sẵn, gửi nhanh, tốn thông điệp nền (ví dụ OLSR).
- Reactive: tìm đường khi cần, tiết kiệm lúc nhàn rỗi, nhưng gói đầu tiên chờ lâu hơn (ví dụ AODV).
- Chọn theo mức độ thay đổi của topo, tần suất gửi, số nút, pin và độ trễ chấp nhận được.

## Tự kiểm tra

1. Một mạng cứu hộ có 100 nút nhưng chỉ vài nút gửi vị trí mỗi phút. Vì sao có thể cân nhắc reactive?
2. Nếu tất cả nút liên tục trao đổi cảnh báo, nhược điểm nào của reactive bộc lộ rõ hơn?
3. Một mạng cần gửi lệnh điều khiển có yêu cầu độ trễ rất thấp ngay từ gói đầu tiên. Nên nghiêng về họ giao thức nào?

**Đáp án.** (1) Vì ít nút gửi nên ít lần phải tìm đường, trong khi proactive vẫn phải tốn thông điệp nền cho cả 100 nút, tiêu hao pin vô ích. (2) Mỗi lần gửi đều phải tìm đường nên số thông điệp hỏi đường rất lớn và gói đầu tiên của mỗi luồng bị chờ. (3) Proactive, vì đường đi đã có sẵn trong bảng nên gói đầu tiên không phải chờ khám phá tuyến.

*Đọc slide K74 số 5, trang 49–52.*
