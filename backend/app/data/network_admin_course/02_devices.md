# PC, switch và router làm việc cùng nhau

**Mục tiêu:** Giải thích được gói tin đi thế nào trong một LAN và giữa hai mạng con, rồi chọn đúng thiết bị (PC, switch hay router) cho từng sơ đồ.

## Ôn lại kiến thức cần có

- **IP và subnet mask** cho biết một máy thuộc mạng nào. Hai máy cùng mạng khi IP AND mask cho cùng một kết quả (xem bài *Địa chỉ IPv4 và chia mạng con*).
- **Gateway** là cổng để đi ra khỏi mạng. Nó phải nằm cùng mạng con với máy.
- **Địa chỉ MAC** là số hiệu 48 bit ghi sẵn trong card mạng, ví dụ `AA:BB:CC:11:22:33`. Nó gắn với phần cứng và không đổi khi bạn chuyển sang mạng khác, giống số khung xe. IP thì đặt được và đổi được, giống biển số.
- **Gói tin (packet)** là dữ liệu mang địa chỉ IP nguồn và IP đích. Khi đi trên một đoạn dây, gói tin được đặt vào **khung (frame)** mang địa chỉ MAC nguồn và MAC đích của đoạn dây đó.

## Hình dung một khu chung cư

Hãy nghĩ mỗi mạng LAN là một tòa nhà.

- **PC** là cư dân: gửi và nhận thư.
- **Switch** là bác bảo vệ trong tòa nhà: biết căn hộ nào (MAC) ở cổng nào, nên đưa thư nội bộ đúng cửa.
- **Router** là bưu điện: chuyển thư **giữa các tòa nhà** (giữa các mạng) dựa trên địa chỉ khu (IP mạng).

Thư gửi trong cùng tòa nhà thì bác bảo vệ lo. Thư gửi sang tòa khác thì phải đưa ra bưu điện.

## PC: nơi gửi và nhận

Một PC cần tối thiểu **IP và subnet mask**. Muốn gửi tới địa chỉ ở mạng khác, PC cần thêm **default gateway**. Lệnh `ping` cho biết đích có trả lời không. Nhưng một lần ping thất bại chưa đủ để kết luận dây hoặc router hỏng: nguyên nhân có thể là IP, mask hoặc gateway đặt sai.

## Switch: nối các máy cùng LAN

Switch làm việc với **địa chỉ MAC**, không quan tâm IP. Nó có một bảng ghi "MAC này nằm ở cổng nào", và tự học bảng đó:

1. Khung đi vào cổng 1 mang MAC nguồn `AA` thì switch ghi nhớ "`AA` ở cổng 1".
2. Nếu đã biết MAC đích nằm ở cổng nào, switch gửi khung ra đúng cổng đó.
3. Nếu chưa biết, switch gửi ra mọi cổng khác (gọi là *flood*). Khi máy đích trả lời, switch học thêm được một dòng nữa.

Ví dụ ba PC và một switch: đặt ba PC cùng một mạng, `192.168.1.11/24`, `192.168.1.12/24`, `192.168.1.13/24`, rồi nối từng PC vào switch. Ba máy ping được nhau mà **không cần router và không cần gateway**.

## Router: nối các mạng IP

Router có **một giao diện cho mỗi mạng** mà nó nối trực tiếp. Với hai PC ở hai dải khác nhau, router dùng hai giao diện: `192.168.10.1/24` và `192.168.20.1/24`. Router nhận gói ở một giao diện, xem IP đích, tra **bảng định tuyến** rồi chuyển ra giao diện phù hợp. Nếu mạng đích không nối trực tiếp, router cần thêm một **tuyến tĩnh** (do bạn gõ tay) hoặc một **giao thức định tuyến** như RIP (do router tự học).

| Thiết bị | Làm việc dựa trên | Thông tin cần cấu hình | Vai trò |
| --- | --- | --- | --- |
| PC | IP | IP, mask, gateway | Tạo và nhận lưu lượng |
| Switch | MAC | Gần như không cần (chỉ cắm đúng cổng) | Nối nhiều PC trong cùng LAN |
| Router | IP | IP từng giao diện, tuyến đi | Chuyển gói giữa các mạng |

## Một gói tin đi qua router như thế nào

PC1 `192.168.10.10/24` ping PC2 `192.168.20.10/24` qua một router:

1. PC1 so sánh IP đích với mask của mình: `192.168.20.x` khác mạng `192.168.10.0`, nên nó gửi gói cho **gateway** `192.168.10.1`. PC1 tìm MAC của gateway bằng **ARP**, tức là hỏi cả mạng "ai có IP `192.168.10.1`, cho tôi MAC".
2. PC1 đặt gói vào khung có MAC đích là MAC của router. Khung đi tới router (qua switch nếu có).
3. Router mở gói, thấy IP đích `192.168.20.10`, tra bảng định tuyến và thấy mạng `192.168.20.0` nối ở giao diện thứ hai.
4. Router đóng gói vào một **khung mới** có MAC đích là MAC của PC2, rồi gửi ra giao diện đó.
5. PC2 nhận gói và trả lời theo đường ngược lại.

Điều đáng nhớ: **IP đích giữ nguyên suốt đường đi, còn MAC thay đổi ở mỗi chặng.** IP cho biết đi đâu, MAC cho biết giao cho ai ở chặng kế tiếp.

## Những chỗ dễ nhầm

- **Ping thất bại không có nghĩa là hỏng dây.** Hãy kiểm tra IP, mask, gateway trước khi nghi ngờ phần cứng.
- **Switch không cần IP để chuyển khung** trong LAN. Hai PC cùng mạng không cần gateway.
- **Gateway là địa chỉ của router, không phải của switch.** Switch (loại cơ bản dùng trong bài này) không có vai trò gateway.
- **Router cần tuyến cả chiều đi lẫn chiều về.** Gói đến được PC2 nhưng phản hồi không về được PC1 thì ping vẫn báo lỗi.

## Tóm tắt

- PC gửi và nhận; switch nối các máy cùng mạng bằng MAC; router nối các mạng khác nhau bằng IP.
- Gói tin gửi sang mạng khác phải đi qua gateway.
- IP đích không đổi, MAC thay đổi ở mỗi chặng.
- Router biết mạng đích nhờ nối trực tiếp, tuyến tĩnh hoặc giao thức định tuyến.

## Tự kiểm tra

1. PC1 `192.168.1.11/24` ping PC2 `192.168.1.12/24` qua switch. Gateway có bắt buộc không?
2. PC2 đổi thành `192.168.2.12/24`. Cần bổ sung gì để hai máy ping được nhau?
3. Khi gói đi từ PC1 qua router tới PC2, địa chỉ nào thay đổi giữa hai chặng: IP đích hay MAC đích?

**Đáp án.** (1) Không bắt buộc, vì hai máy cùng mạng `192.168.1.0/24` nên gửi trực tiếp cho nhau. (2) Cần một router có hai giao diện, ví dụ `192.168.1.1/24` và `192.168.2.1/24`; PC1 đặt gateway `192.168.1.1`, PC2 đặt gateway `192.168.2.1`. (3) MAC đích thay đổi (từ MAC của router sang MAC của PC2), còn IP đích vẫn là IP của PC2.
