# Kiểm tra kết nối và tìm lỗi cấu hình

**Mục tiêu:** Tìm được nguyên nhân mất kết nối bằng cách kiểm tra lần lượt dây nối, địa chỉ IP, gateway và tuyến đi.

## Ôn lại kiến thức cần có

- Hai máy cùng mạng khi IP AND mask cho cùng kết quả; khác mạng thì phải đi qua gateway.
- Gateway phải **cùng mạng con** với máy và là địa chỉ giao diện của router.
- Địa chỉ đầu của mạng (địa chỉ mạng) và địa chỉ cuối (broadcast) **không** gán cho thiết bị.
- Gói đi được tới đích còn **phản hồi cũng phải về được**: mạng cần đường cả hai chiều.

## Chẩn đoán như bác sĩ: từ triệu chứng đến nguyên nhân

Khi mạng không thông, đừng đoán và thử lung tung. Hãy kiểm tra theo thứ tự **từ dưới lên**: dây vật lý, rồi địa chỉ, rồi gateway, rồi tuyến đi. Lỗi ở tầng dưới thì mọi thứ phía trên đều vô nghĩa, nên kiểm tra theo thứ tự này sẽ tiết kiệm thời gian.

## Quy trình bốn bước

1. **Kiểm tra liên kết.** Thiết bị có nối đúng cổng không? Có cổng nào bị dùng hai lần không? Cổng router đã `no shutdown` chưa?
2. **Kiểm tra địa chỉ.** Mỗi giao diện có IP riêng, mask đúng và không trùng địa chỉ mạng hay broadcast không? Hai máy có trùng IP không?
3. **Kiểm tra cổng ra.** Nếu đích ở mạng khác, PC có gateway **cùng mạng con** với chính nó không?
4. **Kiểm tra tuyến.** Router có mạng đích (nối trực tiếp, tuyến tĩnh hoặc RIP) không? **Chiều về** có tuyến ngược không?

## Các lệnh dùng để kiểm tra

| Lệnh | Chạy ở đâu | Cho biết gì |
| --- | --- | --- |
| `ipconfig` | PC | IP, mask, gateway của PC |
| `ping <địa chỉ>` | PC | Đích có trả lời không |
| `show ip interface brief` | Router | Trạng thái và IP từng cổng |
| `show ip route` | Router | Các mạng router đã biết và đường đi tới chúng |

Khi xem trạng thái cổng, thường gặp ba kiểu: `administratively down` nghĩa là cổng đang bị tắt (quên `no shutdown`); `down` nghĩa là chưa có liên kết (dây chưa nối hoặc sai cổng); `up` ở cả hai cột nghĩa là cổng đã hoạt động. Với cáp serial, thiếu `clock rate` ở đầu DCE cũng làm liên kết không lên.

## Đọc kết quả ping

- **Request timed out:** gói đã gửi đi nhưng không có phản hồi. Có thể gói bị mất giữa đường, hoặc phản hồi không có đường về.
- **Destination host unreachable:** một thiết bị trên đường (có thể chính PC của bạn) báo rằng nó không biết đường tới đích. Thường do thiếu gateway hoặc thiếu tuyến.

Ping thành công chỉ chứng minh một luồng đi và về hoạt động ở thời điểm thử. Ping thất bại chỉ báo có vấn đề trên đường đi, chưa cho biết vấn đề ở đâu, nên cần dùng bốn bước trên để khoanh vùng.

## Tập tự sửa lỗi

Hãy **cố ý gây lỗi rồi sửa**. Đây là cách học nhanh nhất:

- **Bài một router.** Đổi gateway của PC1 thành `192.168.20.1`. Ping thất bại vì PC1 không thể gửi trực tiếp cho một gateway nằm ngoài mạng `192.168.10.0/24` của nó. Đổi lại `192.168.10.1` và thử tiếp.
- **Bài ba PC và switch.** Đặt hai PC cùng địa chỉ `192.168.1.11`. Đây là **xung đột IP**; hãy cấp lại một địa chỉ chưa dùng.
- **Bài hai router.** Bỏ tuyến tĩnh chiều về trên Router2, rồi kiểm tra: gói vẫn đi tới PC2 nhưng phản hồi không quay lại PC1, nên ping từ PC1 vẫn báo lỗi.

## Những chỗ dễ nhầm

- **Sửa nhiều chỗ cùng lúc.** Mỗi lần chỉ sửa một thứ rồi ping lại, nếu không bạn không biết thay đổi nào đã có tác dụng.
- **Chỉ kiểm tra một chiều.** Ping tới PC2 mà không có phản hồi chưa chắc lỗi nằm ở đường đi, có thể lỗi ở tuyến về.
- **Tin vào cảm giác** thay vì bảng cấu hình. Hãy so sánh từng giao diện với bảng địa chỉ bạn đã lập.

## Tóm tắt

- Kiểm tra theo thứ tự: dây, địa chỉ, gateway, tuyến.
- `ipconfig`, `ping`, `show ip interface brief` và `show ip route` là bộ lệnh cơ bản.
- Luôn nhớ kiểm tra cả **chiều về**.
- Mỗi lần chỉ sửa một lỗi, rồi kiểm tra lại.

## Tự kiểm tra

1. PC `192.168.10.5/24` đặt gateway `192.168.20.1`. Ping sang mạng khác thất bại. Lỗi nằm ở bước nào trong bốn bước?
2. Ping từ PC1 tới PC2 báo timed out, nhưng PC1 ping được gateway của mình. Bạn kiểm tra gì tiếp theo?
3. `show ip interface brief` cho thấy một cổng ở trạng thái `administratively down`. Cần làm gì?

**Đáp án.** (1) Bước 3, kiểm tra cổng ra: gateway `192.168.20.1` không cùng mạng với PC. (2) Kiểm tra bước 4: router có tuyến tới mạng của PC2 không, và quan trọng là có tuyến ngược về mạng của PC1 không. (3) Vào cổng đó và gõ `no shutdown` để bật.
