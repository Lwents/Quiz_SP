# Thực hành ba sơ đồ mạng Tuần 1

**Mục tiêu:** Tự bố trí thiết bị, nối dây, gán địa chỉ và kiểm tra bằng ping cho ba sơ đồ của Tuần 1 (COMP303).

## Ôn lại kiến thức cần có

- Đọc địa chỉ dạng `192.168.10.10/24`: 24 bit đầu là phần mạng, nên mạng của máy này là `192.168.10.0`.
- Gateway của PC phải **cùng mạng con** với PC, và chính là địa chỉ của giao diện router nối vào mạng đó.
- `/26` có mask `255.255.255.192`, mỗi mạng có 64 địa chỉ, các mạng bắt đầu ở `.0`, `.64`, `.128`, `.192` (xem bài *Từ một khối /24 đến nhiều mạng /26*).
- Trên router, lệnh `enable` vào chế độ đặc quyền, `configure terminal` vào chế độ cấu hình, và `no shut` (hay `no shutdown`) **bật** một cổng vì cổng router mặc định đang tắt.

## Cách làm các bài này

Mở **Phòng thực hành mạng** bằng nút ở đầu trang khóa học. Các bài dưới đây là cách triển khai mẫu để luyện kỹ năng. Địa chỉ IP chỉ là ví dụ và bạn có thể đổi, miễn là vẫn đúng quy tắc mạng con.

Với mỗi bài hãy làm theo bốn bước: **vẽ sơ đồ và ghi địa chỉ lên giấy trước**, đặt thiết bị và nối dây, gán IP, rồi ping để kiểm tra. Làm đúng thứ tự này thì khi lỗi, bạn sẽ biết mình sai ở bước nào.

## Bài 1: Một router, hai PC, hai dải IP

**Sơ đồ:** `PC1 — Router — PC2`.

| Thiết bị | IP / mask | Gateway |
| --- | --- | --- |
| PC1 | `192.168.10.10/24` | `192.168.10.1` |
| Router, giao diện phía PC1 | `192.168.10.1/24` | — |
| Router, giao diện phía PC2 | `192.168.20.1/24` | — |
| PC2 | `192.168.20.10/24` | `192.168.20.1` |

Nối đúng các giao diện rồi **ping từ PC1 đến PC2**. Nếu thành công, bạn đã thấy một router nối hai mạng khác nhau. Gateway của mỗi PC là giao diện router nằm cùng mạng với PC đó.

## Bài 2: Ba PC và một switch

**Sơ đồ:** cả ba PC cùng nối vào một switch.

Đặt địa chỉ `192.168.1.11/24`, `192.168.1.12/24`, `192.168.1.13/24` và ping từng cặp (PC1–PC2, PC1–PC3, PC2–PC3). Sau đó **cố ý đổi PC3 sang `192.168.2.13/24`** và giải thích vì sao PC3 không còn liên lạc được với hai máy kia trong mô hình này.

Gợi ý: so sánh mạng của PC3 (`192.168.2.0/24`) với mạng của hai máy còn lại (`192.168.1.0/24`). Switch chỉ nối các máy trong cùng một mạng, muốn nối hai mạng khác nhau thì cần router.

## Bài 3: Hai router và các PC

**Sơ đồ:** `PC1 — Router1 — Router2 — PC2`.

Theo tài liệu hướng dẫn của học phần, dùng **một khối `192.168.1.0/24` chia thành các mạng con `/26`**:

| Mạng | Dùng cho |
| --- | --- |
| `192.168.1.0/26` | LAN bên trái (PC1 và Router1) |
| `192.168.1.64/26` | Đường nối giữa hai router |
| `192.168.1.128/26` | LAN bên phải (Router2 và PC2) |

| Thiết bị | Giao diện | IP / mask | Gateway |
| --- | --- | --- | --- |
| PC1 | — | `192.168.1.10/26` | `192.168.1.1` |
| Router1 | `F0/1` | `192.168.1.1/26` | — |
| Router1 | `S0/0` | `192.168.1.65/26` | — |
| Router2 | `S0/1` | `192.168.1.66/26` | — |
| Router2 | `F0/0` | `192.168.1.130/26` | — |
| PC2 | — | `192.168.1.150/26` | `192.168.1.130` |

Sau khi gán địa chỉ, làm tiếp hai việc: bật các cổng router bằng `no shut`, rồi khai báo các mạng trên **RIP** ở cả hai router để chúng trao đổi thông tin đường đi. Nếu thiếu một trong hai việc này, ping từ PC1 sang PC2 sẽ không thành công.

> "Dùng 1 dải IP" nghĩa là lấy các mạng con từ cùng một khối `/24`, không có nghĩa mọi giao diện nằm trong cùng một mạng con. Hướng dẫn gốc dùng subnet mask `255.255.255.192` cho các giao diện.

## Những lỗi hay gặp

- **Quên `no shut`:** cổng vẫn tắt, nên dây đã nối mà không có liên kết.
- **Gateway sai mạng:** PC không gửi được ra ngoài mạng của nó.
- **Gõ nhầm mask:** đặt `/24` ở chỗ cần `/26` làm máy tưởng mình ở mạng khác.
- **Thiếu RIP hoặc tuyến:** ping gần (tới gateway) được nhưng ping xa (sang PC bên kia) thất bại.

## Bàn giao bài thực hành

Với mỗi sơ đồ, ghi lại **bảng địa chỉ IP**, **ảnh hoặc bản lưu sơ đồ**, **kết quả ping thành công** và **một lỗi bạn đã tự tạo rồi sửa** (ví dụ ở Bài 2: đổi IP của PC3). Mục lỗi tự tạo giúp bạn học cách tìm lỗi ở bài sau.

## Tóm tắt

- Một router nối hai mạng thì mỗi giao diện thuộc một mạng; gateway của PC là giao diện router cùng mạng.
- Các máy cùng mạng chỉ cần switch, không cần gateway.
- Khi có hai router, ngoài địa chỉ còn cần `no shut` và RIP (hoặc tuyến tĩnh) để các mạng ở xa biết đường.

## Tự kiểm tra

1. Ở Bài 1, vì sao gateway của PC2 là `192.168.20.1` chứ không phải `192.168.10.1`?
2. Ở Bài 3, vì sao PC2 `192.168.1.150/26` thuộc mạng `192.168.1.128/26`?
3. Hai PC cùng mạng nối chung một switch, ping được nhau nhưng không ping được PC ở mạng khác. Còn thiếu thiết bị hoặc cấu hình nào?

**Đáp án.** (1) Gateway phải cùng mạng với PC. PC2 thuộc `192.168.20.0/24` nên gateway là giao diện router `192.168.20.1`. (2) Với `/26`, các mạng bắt đầu ở `.0`, `.64`, `.128`, `.192`. Địa chỉ `.150` nằm giữa `.128` và `.191` nên thuộc mạng `.128/26`. (3) Cần một router nối hai mạng, cùng gateway trên mỗi PC và (nếu có nhiều router) tuyến hoặc RIP.
