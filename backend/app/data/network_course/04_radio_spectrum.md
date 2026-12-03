# Tần số, vật cản và dải ISM

**Mục tiêu:** Dùng mối quan hệ giữa tần số và bước sóng để giải thích lựa chọn môi trường truyền, và hiểu vì sao các thiết bị trên dải ISM vẫn có thể nhiễu nhau.

## Ôn lại kiến thức cần có

- **Sóng điện từ truyền với tốc độ ánh sáng** $c \approx 3 \times 10^8$ m/s trong không khí (Vật lý 12).
- **Công thức sóng:** bước sóng $\lambda$ (đọc là "lam-đa"), tần số $f$ và tốc độ truyền $c$ liên hệ với nhau bằng

$$\lambda = \frac{c}{f}$$

- **Tần số** $f$ đo bằng hertz (Hz), là số dao động trong một giây. $1\ \text{MHz} = 10^6\ \text{Hz}$ và $1\ \text{GHz} = 10^9\ \text{Hz}$.
- **Bước sóng** $\lambda$ đo bằng mét, là quãng đường sóng đi được trong một chu kỳ dao động.
- **Phổ điện từ:** sóng radio, vi-ba, hồng ngoại, ánh sáng nhìn thấy, tia X… đều là sóng điện từ, xếp theo tần số.

## Tần số càng cao thì bước sóng càng ngắn

Từ công thức $\lambda = c / f$, tần số tăng thì bước sóng giảm. Hãy tính bước sóng của các dải mà Wi-Fi hay dùng, lấy $c = 3 \times 10^8$ m/s:

| Tần số | Phép tính | Bước sóng |
| --- | --- | --- |
| 900 MHz | $3 \times 10^8 / (9 \times 10^8)$ | khoảng 33 cm |
| 2,4 GHz | $3 \times 10^8 / (2{,}4 \times 10^9)$ | 12,5 cm |
| 5 GHz | $3 \times 10^8 / (5 \times 10^9)$ | 6 cm |

Trong cùng điều kiện, **tín hiệu tần số cao thường suy hao nhanh hơn và khó vượt vật cản hơn**. Đổi lại, nó có thể hỗ trợ kênh truyền dung lượng lớn hơn. Đây là một **xu hướng**, cần xét cùng công suất phát, ăng-ten và môi trường. Nó không phải quy tắc đủ để đoán chính xác tốc độ.

Vì vậy Wi-Fi 5 GHz thường nhanh hơn nhưng yếu hơn qua tường so với 2,4 GHz.

## Ba kiểu truyền trong slide

| Kiểu | Đặc điểm | Hợp với |
| --- | --- | --- |
| **Radio tần số thấp** | Đi xa và vượt một số vật cản tốt hơn, nhưng thường dành cho lưu lượng thấp | Phủ sóng rộng, dữ liệu ít |
| **Viba** | Thường dùng đường truyền định hướng giữa hai điểm có tầm nhìn tương đối thông suốt; cũng xuất hiện trong hạ tầng di động và thông tin vệ tinh | Nối hai trạm trên cao |
| **Hồng ngoại** | Phù hợp phạm vi gần hoặc không gian kín; vật cản che đường đi rất rõ; có thể phát chùm tia hướng đích hoặc phủ trong phòng | Điều khiển từ xa, trong phòng |

Một đường truyền giữa hai mái nhà cần khảo sát **tầm nhìn**, **độ cao ăng-ten** và **ảnh hưởng thời tiết**. Chỉ biết "hai nhà cách nhau 500 m" là chưa đủ để chọn thiết bị.

## Dải ISM là gì?

**ISM** là *Industrial, Scientific, Medical* (công nghiệp, khoa học, y tế). Đây là những dải tần được phép dùng chung mà không cần xin giấy phép riêng cho từng thiết bị. Slide lấy Wi-Fi, Bluetooth và các thiết bị tầm ngắn làm ví dụ.

Vì dùng chung nên **không có kênh riêng tuyệt đối**. Thiết bị ở gần nhau, kể cả loại khác mục đích, vẫn có thể gây nhiễu cho nhau. Ví dụ lò vi sóng cũng hoạt động quanh 2,4 GHz và có thể làm Wi-Fi giật khi đang nấu.

Trên băng 2,4 GHz, các kênh Wi-Fi chồng lấn lên nhau. Ba kênh 1, 6 và 11 không chồng lấn nên thường được chọn cho các AP đặt gần nhau. Hai AP đặt ở kênh 1 và kênh 3 thì chồng lấn, gây nhiễu lẫn nhau.

Quản lý phổ tần còn phụ thuộc địa điểm và quy định áp dụng. Khi triển khai thực tế, hãy kiểm tra quy định hiện hành thay vì lấy con số giấy phép trong slide cũ làm mặc định.

## Những chỗ dễ nhầm

- **Tần số cao không đồng nghĩa với "tốt hơn".** Nó nhanh hơn ở gần nhưng yếu hơn khi đi xa và qua vật cản.
- **Dải ISM không có nghĩa là "không bị nhiễu".** Dùng chung nên nhiễu là chuyện bình thường.
- **Khoảng cách chưa đủ để chọn thiết bị.** Cần xét cả tầm nhìn, vật cản và nhiễu.

## Tóm tắt

- $\lambda = c / f$: tần số cao thì bước sóng ngắn, thường suy hao nhiều và khó qua vật cản hơn.
- Ba kiểu truyền: radio tần số thấp, viba, hồng ngoại.
- ISM là dải dùng chung, nên các thiết bị vẫn có thể nhiễu nhau; cần cấu hình kênh và khảo sát thực địa.

## Tự kiểm tra

1. Tính bước sóng của sóng 2,4 GHz. Biết $c = 3 \times 10^8$ m/s.
2. Hai AP dùng kênh gần nhau trong cùng hành lang, một AP đặt sau tủ kim loại. Hãy tách nguyên nhân chậm mạng thành ba nhóm: nhiễu đồng kênh hoặc kênh kề, suy hao do vật cản, và số máy đang chia sẻ AP.
3. Vì sao Wi-Fi 5 GHz thường yếu hơn khi qua tường so với 2,4 GHz?

**Đáp án.** (1) $\lambda = 3 \times 10^8 / (2{,}4 \times 10^9) = 0{,}125$ m, tức 12,5 cm. (2) Nhiễu đồng kênh hoặc kênh kề: hai AP đặt kênh trùng hoặc quá gần (ví dụ 1 và 3) nên nhiễu nhau. Suy hao do vật cản: tủ kim loại chắn sóng của AP đặt sau nó. Số máy chia sẻ AP: nhiều máy cùng chia thông lượng. Để phân biệt, đổi kênh, dời AP ra khỏi tủ và đếm số máy đang kết nối rồi so sánh. (3) Tần số cao hơn có bước sóng ngắn hơn, suy hao nhiều hơn và khó vượt vật cản hơn.

*Đọc slide K74 số 2, trang 1–42.*
