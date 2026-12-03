# Kết nối ở vùng xa và Internet vệ tinh

**Mục tiêu:** Giải thích đường đi của dữ liệu qua vệ tinh, và phân biệt quỹ đạo địa tĩnh với quỹ đạo thấp theo độ trễ và vùng phục vụ.

## Ôn lại kiến thức cần có

- **Tốc độ ánh sáng.** Sóng vô tuyến truyền với tốc độ ánh sáng, khoảng $300\,000$ km/s.
- **Thời gian = quãng đường / tốc độ**, tức $t = s / v$. Đi 300 000 km với tốc độ 300 000 km/s mất đúng 1 giây.
- **Độ trễ (latency)** là thời gian một tín hiệu đi từ nơi gửi tới nơi nhận. **Thời gian khứ hồi (RTT)** là thời gian đi và quay về, ví dụ khi bạn gửi yêu cầu và chờ phản hồi.
- **Quỹ đạo:** vệ tinh bay quanh Trái Đất ở một độ cao nhất định; càng cao thì quãng đường tín hiệu đi càng dài.

## Vì sao cần vệ tinh?

Không phải nơi nào cũng thuận tiện kéo cáp quang hoặc xây trạm di động. Slide nêu các vùng lõm sóng, tàu thuyền và vùng sâu làm tình huống cần một phương án truyền khác. **Internet vệ tinh** là một phương án như vậy.

## Gói tin đi đâu?

1. Thiết bị của người dùng gửi dữ liệu tới modem và ăng-ten.
2. Ăng-ten liên lạc với **vệ tinh**.
3. Vệ tinh chuyển tiếp tới một **trạm gateway** nối với mạng mặt đất, hoặc qua các vệ tinh khác tùy kiến trúc hệ thống.
4. Đường ngược lại mang dữ liệu từ Internet về người dùng.

Vì tín hiệu phải đi thêm các chặng trong không gian, **khoảng cách lan truyền** là một phần quan trọng của độ trễ.

## Hai loại quỹ đạo

| | Vệ tinh địa tĩnh (GEO) | Vệ tinh quỹ đạo thấp (LEO) |
| --- | --- | --- |
| Vị trí | Đứng gần như cố định trên bầu trời đối với người quan sát mặt đất | Ở gần Trái Đất hơn, chuyển động so với mặt đất |
| Ăng-ten mặt đất | Có thể hướng cố định | Phải theo dõi hoặc dùng nhiều vệ tinh nối tiếp nhau |
| Độ trễ do lan truyền | Lớn hơn | Thường nhỏ hơn |
| Điều hệ thống phải lo | Độ trễ lớn | Chuyển kết nối giữa các vệ tinh khi chúng di chuyển |

## Tính thử độ trễ do khoảng cách

Chỉ tính thời gian sóng lan truyền, chưa tính thời gian xử lý của thiết bị.

- **GEO** ở độ cao khoảng 35 786 km. Gói đi từ người dùng lên vệ tinh rồi xuống gateway là $2 \times 35\,786 = 71\,572$ km. Một lượt hỏi–đáp đi và về quãng đường đó hai lần, tức khoảng $4 \times 35\,786 = 143\,144$ km, mất $143\,144 / 300\,000 \approx 0{,}48$ giây, khoảng **480 ms**.
- **LEO** ở độ cao ví dụ khoảng 550 km. Quãng đường hỏi–đáp khoảng $4 \times 550 = 2\,200$ km, mất $2\,200 / 300\,000 \approx 0{,}007$ giây, khoảng **7 ms**.

Chênh lệch này giải thích vì sao gọi video hoặc chơi game qua vệ tinh địa tĩnh thường bị trễ thấy rõ, còn vệ tinh quỹ đạo thấp có độ trễ gần với mạng mặt đất hơn. Độ trễ thực tế còn cao hơn vì xử lý và định tuyến.

## Khi nào chọn giải pháp này?

- Cần phủ vùng xa hoặc khu vực khó xây hạ tầng mặt đất.
- Cần đường dự phòng khi tuyến cáp gặp sự cố.
- Chấp nhận chi phí thiết bị, triển khai và điều kiện nhìn lên bầu trời (ăng-ten cần tầm nhìn thoáng).

Đừng xem số gói cước, giá tiền hay trạng thái triển khai ghi trong slide là thông tin cố định. Đó là ví dụ theo thời điểm biên soạn. Phần cần học là **cách đánh đổi giữa phủ sóng, độ trễ, dung lượng và chi phí**.

## Những chỗ dễ nhầm

- **Độ trễ cao không có nghĩa là tốc độ thấp.** Một liên kết vẫn có thể có băng thông lớn nhưng độ trễ cao.
- **Vệ tinh không "nhanh hơn" cáp.** Nó có ưu thế ở nơi cáp không tới được.
- **Thời tiết và vật che** ảnh hưởng ăng-ten vệ tinh, nên cần khảo sát chỗ lắp.

## Tóm tắt

- Dữ liệu đi từ người dùng lên vệ tinh, xuống gateway rồi vào mạng mặt đất, và ngược lại.
- GEO cố định trên bầu trời nhưng ở cao nên độ trễ lớn; LEO thấp nên độ trễ nhỏ nhưng chuyển động.
- Chọn vệ tinh khi cần phủ vùng xa hoặc dự phòng, và cân nhắc độ trễ, dung lượng, chi phí.

## Tự kiểm tra

1. Một đảo nhỏ cần gửi email và gọi video. Vì sao vệ tinh có thể phù hợp? Nêu hai điều phải kiểm tra trước khi quyết định.
2. Vì sao vệ tinh địa tĩnh cho độ trễ lớn hơn vệ tinh quỹ đạo thấp?
3. Một lượt hỏi–đáp qua vệ tinh ở độ cao 20 000 km mất tối thiểu khoảng bao lâu (chỉ tính lan truyền)?

**Đáp án.** (1) Đảo xa khó kéo cáp nên vệ tinh phủ được. Cần kiểm tra dung lượng và độ trễ có đáp ứng gọi video không, và chi phí cùng điều kiện lắp ăng-ten. (2) Vì GEO ở rất cao, tín hiệu đi quãng đường dài hơn nhiều, còn thời gian tỉ lệ với quãng đường. (3) $4 \times 20\,000 = 80\,000$ km, nên $80\,000 / 300\,000 \approx 0{,}27$ giây, khoảng 270 ms.

*Đọc slide K74 số 2, trang 71–87.*
