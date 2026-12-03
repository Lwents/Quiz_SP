# Access Point, Bridge, Repeater và bảo mật

**Mục tiêu:** Nhìn một sơ đồ mạng và xác định chức năng của AP, cầu vô tuyến và bộ lặp; biết nguyên tắc chọn cấu hình bảo mật cho Wi-Fi.

## Ôn lại kiến thức cần có

- **LAN và switch:** LAN là mạng cục bộ; switch nối các máy trong LAN bằng cáp Ethernet (xem các bài khóa Quản trị mạng).
- **Môi trường truyền dùng chung:** các thiết bị không dây cùng một kênh phải chia nhau thời gian phát (bài *CSMA/CA*).
- **Mã hóa (Tin học):** biến dữ liệu thành dạng người ngoài không đọc được, và chỉ người có **khóa** (ở đây là mật khẩu Wi-Fi) mới đọc lại được.
- **Mật khẩu mạnh:** dài, khó đoán, trộn chữ hoa, chữ thường, số và ký hiệu. Mật khẩu càng ngắn càng dễ bị đoán ra.

## Access Point là gì?

Trong WLAN có hạ tầng, **Access Point (AP)** là điểm mà các máy trạm vô tuyến kết nối vào mạng. Hình dung nó như một **ổ cắm mạng không dây**: điện thoại và laptop "cắm" vào AP, còn AP được nối cáp vào mạng có dây.

Vùng mà một AP phục vụ gọi là **cell**. Máy trạm và AP chia sẻ môi trường truyền, nên chỉ cần thêm AP mà không thiết kế kênh và vị trí hợp lý thì chưa chắc mạng đã tốt hơn.

## Ba chế độ dễ nhầm

| Chế độ trong slide | Chức năng chính | Dấu hiệu nhận biết |
| --- | --- | --- |
| Root/AP | Nhận máy trạm không dây và nối vào mạng hữu tuyến | AP là cổng vào LAN cho điện thoại và laptop |
| Bridge | Nối hai đoạn LAN qua liên kết vô tuyến | Hai đầu cầu thường hướng về nhau; máy trạm có thể không kết nối trực tiếp vào cầu |
| Repeater | Thu rồi phát lại để mở rộng vùng phủ | Không cần cáp Ethernet ở vị trí lặp, nhưng tốn thêm thời gian phát nên thông lượng có thể giảm |

Cách nhớ nhanh: **AP cho người dùng vào**, **bridge nối hai mạng với nhau**, **repeater kéo dài sóng**.

Ví dụ sơ đồ có tòa nhà chính H1 và nhà A bị đường ô tô ngăn cách: hãy tìm liên kết nào là cầu vô tuyến giữa hai LAN. Bên trong từng tòa nhà, máy tính có thể vẫn dùng cáp. "Có cầu vô tuyến" không có nghĩa toàn bộ mạng đều không dây.

## Vì sao repeater làm giảm thông lượng?

Repeater nhận tín hiệu rồi phát lại trên cùng một kênh, nên cùng một dữ liệu chiếm kênh **hai lần**. Giả sử AP cho thông lượng 100 Mb/s; qua repeater đặt cùng kênh thì thông lượng thực tế chỉ còn khoảng một nửa, cỡ 50 Mb/s. Đây là ước lượng thô để thấy lý do, con số thực tế còn phụ thuộc thiết bị.

## Bảo mật Wi-Fi cần nhớ

| Tên | Ý nghĩa | Nên dùng không? |
| --- | --- | --- |
| **Open** | Không yêu cầu xác thực Wi-Fi; ai cũng kết nối được | Chỉ khi chủ ý cho công cộng |
| **WEP** | Giao thức cũ, yếu | Không nên dùng |
| **WPA / WPA2 / WPA3** | Các thế hệ bảo vệ mới hơn (WPA3 mới nhất) | Chọn mức mạnh nhất mà thiết bị hỗ trợ |
| **WPS** | Cách hỗ trợ ghép nối thiết bị nhanh; **không phải** cơ chế mã hóa thay cho WPA | Chỉ là tiện ích ghép nối |

Khi cấu hình thật, chọn mức bảo mật **mạnh nhất mà tất cả thiết bị của bạn hỗ trợ** và đặt mật khẩu đủ tốt.

## Những chỗ dễ nhầm

- **WPS không phải một chuẩn mã hóa.** Nó chỉ giúp ghép nối, còn mã hóa vẫn là WPA/WPA2/WPA3.
- **Thêm AP không tự làm mạng nhanh hơn.** AP đặt gần nhau cùng kênh có thể gây nhiễu.
- **Repeater không phải bridge.** Repeater mở rộng vùng phủ cho cùng một mạng, còn bridge nối hai đoạn mạng.

## Tóm tắt

- AP là điểm vào mạng cho máy trạm không dây; vùng phục vụ gọi là cell.
- Root/AP cho người dùng vào, Bridge nối hai LAN, Repeater thu và phát lại để kéo dài vùng phủ.
- Open không bảo vệ, WEP yếu, WPA/WPA2/WPA3 mạnh dần; WPS chỉ là cách ghép nối.

## Tự kiểm tra

1. Một AP trên tầng 2 nối cáp vào switch và cho điện thoại dùng Wi-Fi: đó là chế độ nào?
2. Hai thiết bị chĩa ăng-ten qua sân để nối hai LAN: đó là chức năng gì?
3. Một thiết bị đặt giữa hành lang chỉ thu và phát lại tín hiệu: đó là chức năng gì và nhược điểm là gì?
4. Wi-Fi của quán cà phê không cần mật khẩu. Đó là cấu hình bảo mật nào và rủi ro là gì?

**Đáp án.** (1) Root/AP, vì nó nhận máy trạm không dây và nối vào mạng có dây. (2) Bridge (cầu nối vô tuyến). (3) Repeater; nhược điểm là tốn thêm thời gian phát nên thông lượng có thể giảm. (4) Open; ai cũng kết nối được và dữ liệu không được bảo vệ như khi dùng WPA2 hoặc WPA3.

*Đọc slide K74 số 2, trang 43–70.*
