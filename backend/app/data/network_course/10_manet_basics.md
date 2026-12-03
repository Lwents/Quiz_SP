# MANET: mạng tự tổ chức khi các nút di chuyển

**Mục tiêu:** Phân biệt MANET với WLAN dùng AP và hiểu ý nghĩa của single-hop, multi-hop, mạng phẳng và mạng phân cấp.

## Ôn lại kiến thức cần có

- **Đồ thị:** một sơ đồ gồm các **điểm** (nút) và các **đường nối** (liên kết). Ta dùng đồ thị để vẽ mạng: mỗi máy là một điểm, hai máy nghe được nhau thì nối bằng một đường.
- **Hop (chặng):** mỗi lần gói tin đi qua một liên kết là một hop. Đi từ A tới C qua B là 2 hop.
- **Vùng phủ sóng:** mỗi thiết bị chỉ nghe được các thiết bị trong phạm vi sóng của nó (bài *Vùng phủ, chuyển vùng, trạm ẩn và trạm lộ*).
- **WLAN có AP** (bài *Access Point, Bridge, Repeater*): máy trạm kết nối qua một AP cố định, và AP nối vào mạng có dây.

## MANET là gì?

**MANET** (Mobile Ad hoc NETwork, mạng tùy biến di động) là mạng mà các nút **không cần một thiết bị hạ tầng cố định** như AP để bắt đầu liên lạc. Mỗi nút vừa là máy dùng ứng dụng, vừa **chuyển tiếp gói tin** cho các nút khác, giống như người trong một đám đông chuyền thư cho nhau.

Ví dụ: tại hiện trường cứu hộ, các đội mang theo thiết bị có thể tạo một mạng tạm khi hạ tầng bị hỏng.

| | WLAN dùng AP | MANET |
| --- | --- | --- |
| Hạ tầng | Có AP cố định | Không cần hạ tầng cố định |
| Đường đi | Máy trạm đi qua AP | Có thể đi qua nhiều nút trung gian |
| Vai trò nút | Máy trạm chỉ là người dùng | Mỗi nút vừa dùng vừa chuyển tiếp |
| Khi cấu hình thay đổi | Ít thay đổi | Thay đổi liên tục khi nút di chuyển |

## Một hop hay nhiều hop?

Nếu A gửi trực tiếp tới B, đó là liên kết **một chặng** (single-hop). Nếu A không nghe được C nhưng nghe được B, và B nghe được C, thì A có thể gửi theo đường **A → B → C**. B là nút trung gian, nên đường đi **nhiều chặng** (multi-hop) này cần khả năng định tuyến.

```text
A ~~~~~ B ~~~~~ C        A và C không nghe nhau, nhưng đều nghe được B
```

Khi B di chuyển hoặc hết pin, đường A–C có thể mất, và mạng phải tìm đường khác.

## Mạng phẳng và mạng phân cấp

- **Mạng phẳng (flat):** các nút có vai trò gần ngang nhau, ai cũng chuyển tiếp như ai.
- **Mạng phân cấp:** các nút được nhóm thành **cụm** (*cluster*). Mỗi cụm có một **nút chủ** hỗ trợ quản lý và liên lạc giữa các cụm.

| | Mạng phẳng | Mạng phân cấp |
| --- | --- | --- |
| Ưu điểm | Đơn giản, không có điểm yếu duy nhất | Giảm độ phức tạp quản lý khi mạng lớn |
| Nhược điểm | Mạng lớn thì quản lý phức tạp | Nút chủ trở thành điểm quan trọng, cần bảo vệ |

## Vì sao MANET khó hơn mạng cố định?

- **Topo thay đổi** khi các nút di chuyển, nên đường đi phải được cập nhật liên tục.
- **Thiết bị không đồng đều:** mỗi nút có sức mạnh và pin khác nhau.
- **Pin hạn chế:** một nút bị dùng chuyển tiếp quá nhiều sẽ nhanh hết pin.
- **Băng tần chia sẻ** và có thể bị nhiễu.

Một đường đi ít hop chưa chắc là tốt nhất nếu một nút trung gian sắp hết pin hoặc liên kết rất yếu. Vì vậy giao thức phải cân bằng **độ trễ tìm đường**, **lượng thông điệp điều khiển**, **độ tin cậy** và **năng lượng**.

## Những chỗ dễ nhầm

- **MANET không có nghĩa là "Wi-Fi không có router".** Mỗi nút còn phải tự làm nhiệm vụ chuyển tiếp.
- **Ít hop không phải lúc nào cũng tốt nhất.** Cần xét cả pin và chất lượng liên kết.
- **Mạng phân cấp không tự động tốt hơn mạng phẳng.** Nó đổi sự đơn giản lấy khả năng quản lý mạng lớn.

## Tóm tắt

- MANET là mạng tùy biến, không cần hạ tầng cố định, nút di chuyển và tự chuyển tiếp.
- Single-hop là nghe thẳng nhau; multi-hop cần nút trung gian và định tuyến.
- Phẳng thì các nút ngang nhau; phân cấp thì có cụm và nút chủ.
- Khó khăn chính: topo đổi, pin ít, băng tần chia sẻ.

## Tự kiểm tra

1. Trong đường A → B → C, B rời khỏi vùng phủ. Điều gì xảy ra với gói tin của A?
2. Hãy đề xuất hai cách xử lý: tìm tuyến thay thế qua nút khác, hoặc chờ B quay lại. Cách nào hợp với liên lạc khẩn cấp?
3. Vì sao một đường ít hop chưa chắc là đường tốt nhất trong MANET?

**Đáp án.** (1) Đường A–C đứt, gói tin của A không tới được C nếu không có tuyến khác. (2) Tìm tuyến thay thế qua nút khác hợp với liên lạc khẩn cấp hơn, vì không biết B có quay lại hay không và chờ đợi làm chậm liên lạc. (3) Vì một nút trên đường đó có thể sắp hết pin hoặc liên kết rất yếu, khiến đường đứt sớm hoặc mất gói nhiều.

*Đọc slide K74 số 5, trang 1–24.*
