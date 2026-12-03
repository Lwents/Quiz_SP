# Kết nối ba router và học đường đi với RIP

**Mục tiêu:** Cấu hình ba LAN và ba liên kết router theo sơ đồ tam giác, và hiểu vì sao định tuyến phải có đường **cả hai chiều**.

## Ôn lại kiến thức cần có

- **Chia mạng con:** mượn $n$ bit từ phần host thì tạo được $2^n$ mạng con (xem bài *Địa chỉ IPv4 và chia mạng con*). Mỗi mạng có $2^h - 2$ địa chỉ gán được cho thiết bị, với $h$ là số bit host.
- **Gateway** của PC là giao diện router cùng mạng với PC đó.
- **Định tuyến:** router chỉ biết các mạng nối trực tiếp vào nó. Muốn biết mạng ở xa, cần **tuyến tĩnh** (gõ tay) hoặc **giao thức định tuyến** (router tự học).
- **RIP** (Routing Information Protocol) là giao thức định tuyến đơn giản: các router định kỳ gửi cho nhau danh sách mạng mà mình biết, và chọn đường đi qua **ít router nhất**. RIP coi đích cách 16 router là không đến được, nên chỉ dùng cho mạng nhỏ.
- **Cáp serial** nối hai router có hai đầu: **DCE** (cấp nhịp đồng bộ) và **DTE**. Đầu DCE phải đặt `clock rate`, nếu không liên kết không lên.

## Sơ đồ bài này

Sơ đồ gốc của học phần là tam giác R1–R2–R3, mỗi router có một PC. Tất cả địa chỉ nằm trong khối `192.168.1.0/24` và dùng mask `/27` (`255.255.255.224`), tạo tám mạng con với bước nhảy 32.

## Vì sao mượn 3 bit để thành `/27`?

Đếm sơ đồ trước: có 3 LAN cho PC và 3 liên kết giữa router, vậy cần **6 mạng con**. Một khối `/24` còn 8 bit host để chia.

- Mượn 2 bit chỉ tạo $2^2 = 4$ mạng, thiếu.
- Mượn 3 bit tạo $2^3 = 8$ mạng, đủ. Prefix thành $24 + 3 = 27$, tức `/27`. Bài dùng 6 mạng, còn 2 mạng dự phòng.

Sau khi mượn 3 bit còn 5 bit host: $2^5 = 32$ địa chỉ mỗi mạng, trong đó 30 địa chỉ gán được cho thiết bị. Mask `/27` kết thúc bằng 224, nên các mạng cách nhau $256 - 224 = 32$ ở octet cuối. Ví dụ `.0/27` chạy từ `.0` đến `.31`, còn `.32/27` chạy từ `.32` đến `.63`.

| Kết nối | Mạng con | Cặp địa chỉ ví dụ trong hướng dẫn |
| --- | --- | --- |
| PC1 – R1 | 192.168.1.0/27 | PC1 .2, R1 .1 |
| R1 – R2 | 192.168.1.32/27 | R1 .40, R2 .41 |
| PC2 – R2 | 192.168.1.64/27 | R2 .65, PC2 .66 |
| R2 – R3 | 192.168.1.96/27 | R2 .97, R3 .98 |
| PC3 – R3 | 192.168.1.128/27 | R3 .129, PC3 .130 |
| R3 – R1 | 192.168.1.160/27 | R3 .161, R1 .162 |

## Thực hành từ canvas trống

### 1. Thêm thiết bị

Trong RouterSim, bấm biểu tượng **Host** ba lần và **Router 2600** ba lần. Kéo R1, R2 lên phía trên và R3 xuống dưới thành hình tam giác; đặt một PC cạnh mỗi router. Nhấp phải PC → **Configs** để đặt tên PC1, PC2, PC3. Tên router sẽ đặt bằng lệnh `hostname`.

### 2. Tự nối cáp

Nhấp phải thiết bị đầu tiên, chọn cổng trên hình mặt sau; nhấp phải thiết bị bên kia rồi chọn cổng còn lại. Làm theo bảng:

| Kết nối | Cổng đầu 1 | Cổng đầu 2 | Subnet | Đầu DCE |
| --- | --- | --- | --- | --- |
| PC1 – R1 | PC1 Eth0 | R1 F0/1 | 192.168.1.0/27 | — |
| R1 – R2 | R1 S0/1 | R2 S0/1 | 192.168.1.32/27 | R1 S0/1 |
| PC2 – R2 | PC2 Eth0 | R2 F0/1 | 192.168.1.64/27 | — |
| R2 – R3 | R2 S0/0 | R3 S0/0 | 192.168.1.96/27 | R2 S0/0 |
| PC3 – R3 | PC3 Eth0 | R3 F0/1 | 192.168.1.128/27 | — |
| R3 – R1 | R3 S0/1 | R1 S0/0 | 192.168.1.160/27 | R3 S0/1 |

Khi nối cáp serial, bắt đầu chọn cổng ghi là DCE. Trong hộp **Chọn đầu DCE**, chọn **This end · đầu vừa chọn**, rồi bấm **OK** trước khi chọn cổng ở router còn lại. Đầu DCE là đầu sẽ đặt `clock rate 64000`.

### 3. Nhập IP cho các PC

Với từng PC: nhấp phải → **Configs** → chọn **Use the following IP address**, nhập IP, subnet mask và default gateway, rồi bấm **OK**.

| PC | IP address | Subnet mask | Default gateway |
| --- | --- | --- | --- |
| PC1 | 192.168.1.2 | 255.255.255.224 | 192.168.1.1 |
| PC2 | 192.168.1.66 | 255.255.255.224 | 192.168.1.65 |
| PC3 | 192.168.1.130 | 255.255.255.224 | 192.168.1.129 |

Gateway là cổng F0/1 của router nối ngay với PC đó. Ví dụ PC2 thuộc mạng `192.168.1.64/27`, nên gateway của nó phải là R2 `192.168.1.65`, cũng nằm trong mạng `.64–.95`.

### 4. Cấu hình giao diện R1

Nhấp đúp R1. Nếu console hiện `Press RETURN to get started!`, bấm Enter. Gõ **từng dòng** rồi bấm Enter sau mỗi dòng:

```text
enable
configure terminal
hostname R1
interface F0/1
ip address 192.168.1.1 255.255.255.224
no shutdown
exit
interface S0/1
ip address 192.168.1.40 255.255.255.224
clock rate 64000
no shutdown
exit
interface S0/0
ip address 192.168.1.162 255.255.255.224
no shutdown
exit
```

R1 `F0/1` nối LAN PC1; `S0/1` nối R2 và là DCE; `S0/0` nối R3. Vì DCE chỉ là R1 `S0/1`, chỉ trên giao diện đó nhập `clock rate 64000`.

### 5. Cấu hình giao diện R2

Mở console R2. Gõ từng dòng và nhấn Enter:

```text
enable
configure terminal
hostname R2
interface F0/1
ip address 192.168.1.65 255.255.255.224
no shutdown
exit
interface S0/1
ip address 192.168.1.41 255.255.255.224
no shutdown
exit
interface S0/0
ip address 192.168.1.97 255.255.255.224
clock rate 64000
no shutdown
exit
```

R2 `S0/1` cùng mạng `.32/27` với R1 `S0/1`; R2 `S0/0` là đầu DCE của dây sang R3, thuộc mạng `.96/27`.

### 6. Cấu hình giao diện R3

Mở console R3. Gõ từng dòng và nhấn Enter:

```text
enable
configure terminal
hostname R3
interface F0/1
ip address 192.168.1.129 255.255.255.224
no shutdown
exit
interface S0/0
ip address 192.168.1.98 255.255.255.224
no shutdown
exit
interface S0/1
ip address 192.168.1.161 255.255.255.224
clock rate 64000
no shutdown
exit
```

R3 `S0/0` cùng mạng `.96/27` với R2; R3 `S0/1` là DCE của dây về R1, thuộc mạng `.160/27`.

### 7. Cấu hình RIP trên từng router

RIP giúp router học các subnet không cắm trực tiếp vào nó. Mở console từng router; nhập `enable`, `configure terminal`, `router rip`, rồi nhập từng mạng trực tiếp như dưới đây. Sau các lệnh `network`, gõ `end` và `write memory`.

**R1:**

```text
enable
configure terminal
router rip
network 192.168.1.0
network 192.168.1.32
network 192.168.1.160
end
write memory
```

**R2:**

```text
enable
configure terminal
router rip
network 192.168.1.32
network 192.168.1.64
network 192.168.1.96
end
write memory
```

**R3:**

```text
enable
configure terminal
router rip
network 192.168.1.96
network 192.168.1.128
network 192.168.1.160
end
write memory
```

Mỗi router chỉ khai báo các mạng nối trực tiếp vào chính nó. Chẳng hạn R1 không khai báo LAN PC2 `.64` vì mạng đó ở phía sau R2; R1 sẽ học mạng ấy qua RIP.

### 8. Kiểm tra kết quả

Mở PC1 console, nhập từng lệnh:

```text
ipconfig
ping 192.168.1.1
ping 192.168.1.66
ping 192.168.1.130
```

Ping lần lượt kiểm tra gateway R1, PC2 và PC3. Trên từng router, dùng `show ip interface brief` để xem trạng thái cổng và `show ip route` để xem các mạng RIP đã học. Nếu ping gateway thất bại, kiểm tra IP/mask PC, cáp LAN và cổng F0/1. Nếu chỉ ping khác LAN thất bại, kiểm tra clock rate ở đầu DCE và các mạng RIP.

Nhấn **Ctrl+S** để lưu sơ đồ thực hành thành tệp JSON.

> Trong trình mô phỏng web của khóa học, lệnh RIP được mô phỏng ở mức mạng con và trạng thái liên kết để học nguyên lý đường đi. Nó không thay thế đầy đủ bộ định tuyến thật hoặc RouterSim5.

## Vì sao phải có đường cả hai chiều?

Khi PC1 ping PC2, gói đi PC1 → R1 → R2 → PC2. Phản hồi phải đi ngược lại PC2 → R2 → R1 → PC1. Nếu một router chỉ biết đường đi mà không biết đường về, gói tới được đích nhưng **phản hồi lạc mất** và ping vẫn báo lỗi. RIP giải quyết việc này vì mỗi router đều khai báo các mạng của mình và học mạng của các router khác, nên cả hai chiều cùng có tuyến.

## Những lỗi hay gặp

- **Quên `clock rate` ở đầu DCE:** liên kết serial không lên. Mỗi dây serial chỉ có **một** đầu DCE.
- **Quên `no shutdown`:** cổng vẫn tắt.
- **Gateway PC sai:** PC2 phải dùng `192.168.1.65`, không phải `.1`.
- **Khai báo thiếu mạng trong RIP:** router không quảng bá mạng đó, nên các router khác không biết đường tới nó.
- **Khai báo cả mạng ở xa:** chỉ khai báo các mạng **nối trực tiếp** vào chính router đó.

## Tóm tắt

- Sơ đồ tam giác cần 6 mạng con, nên mượn 3 bit và dùng `/27`.
- Mỗi cáp serial có một đầu DCE cần `clock rate`.
- Mỗi router khai báo trên RIP các mạng nối trực tiếp vào nó, và học phần còn lại từ các router khác.
- Ping thành công khi có đường đi và đường về.

## Tự kiểm tra

1. Gateway của PC3 là gì và vì sao thuộc cùng mạng với PC3?
2. Vì sao R1 không cần khai báo mạng `192.168.1.64` trong RIP?
3. Nếu quên `clock rate 64000` trên R1 `S0/1`, liên kết nào bị ảnh hưởng và triệu chứng là gì?
4. Vì sao sơ đồ này cần đúng 6 mạng con?

**Đáp án.** (1) `192.168.1.129` (cổng F0/1 của R3). PC3 `192.168.1.130` và `.129` cùng nằm trong mạng `192.168.1.128/27` (`.128`–`.159`). (2) Mạng `.64` nối vào R2, không nối vào R1; R1 sẽ học nó từ R2 qua RIP. (3) Liên kết R1–R2 (mạng `.32/27`) không lên. Triệu chứng dễ thấy: ping từ R1 tới `192.168.1.41` (cổng của R2 trên liên kết đó) thất bại, và cổng `S0/1` của R1 không ở trạng thái `up`. Nhờ sơ đồ có hình tam giác, PC1 vẫn có thể tới PC2 bằng đường vòng R1 → R3 → R2 nếu RIP đã học đường đó; đây là lợi ích của việc nối vòng. (4) Có 3 LAN (mỗi LAN một mạng) và 3 liên kết giữa các router (mỗi liên kết một mạng), tổng 6.
