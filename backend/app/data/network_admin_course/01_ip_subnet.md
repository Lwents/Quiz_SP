# Địa chỉ IPv4 và chia mạng con

**Mục tiêu:** Từ một địa chỉ IP kèm subnet mask, tự xác định được địa chỉ mạng, dải host, địa chỉ broadcast và gateway; biết chia một dải địa chỉ thành nhiều mạng con trước khi nối thiết bị trong bài thực hành.

## Ôn lại kiến thức cần có

Bài này dùng ba thứ bạn đã học ở cấp 3 (môn Toán và Tin học):

- **Lũy thừa của 2.** Nhớ bảng $2^1 = 2$, $2^2 = 4$, $2^3 = 8$, $2^4 = 16$, $2^5 = 32$, $2^6 = 64$, $2^7 = 128$, $2^8 = 256$. Số địa chỉ của một mạng luôn là lũy thừa của 2.
- **Hệ nhị phân.** Máy tính viết số bằng các chữ số 0 và 1 (gọi là **bit**). Với 8 bit, mỗi vị trí có giá trị lần lượt là `128 64 32 16 8 4 2 1`. Ví dụ `00001101` là $8 + 4 + 1 = 13$, và `11000000` là $128 + 64 = 192$.
- **Phép AND từng bit.** Kết quả bằng 1 chỉ khi cả hai bit đều bằng 1, còn lại bằng 0. Ví dụ `1100` AND `1010` cho `1000`. Ta sẽ dùng phép này để tìm địa chỉ mạng.

Nếu chưa quen, hãy thử đổi `00101010` sang số thập phân. Đáp án là $32 + 8 + 2 = 42$.

## 1. Địa chỉ IP giống địa chỉ nhà

Một địa chỉ nhà gồm hai phần: **tên đường** và **số nhà**. Hai nhà cùng đường thì đi sang nhau trực tiếp được; nhà ở đường khác thì phải đi qua ngã tư.

Địa chỉ IPv4 cũng có hai phần: **phần mạng** (giống tên đường) và **phần host** (giống số nhà). Địa chỉ `192.168.10.25/24` đọc là: 24 bit đầu là phần mạng, 8 bit còn lại là phần host. Dấu `/24` gọi là **prefix**, và nó cho biết chính xác chỗ cắt giữa hai phần.

IPv4 dài 32 bit, thường viết thành bốn số từ 0 đến 255 ngăn cách bởi dấu chấm; mỗi số gọi là một **octet** (8 bit).

## 2. Subnet mask: tấm bìa che phần host

**Subnet mask** là cách viết khác của prefix. Nó là dãy 32 bit gồm toàn bit 1 ở phần mạng rồi tới toàn bit 0 ở phần host.

- `/24` là 24 bit 1 liên tiếp: `11111111.11111111.11111111.00000000`, viết thập phân là `255.255.255.0`.
- `/26` là 26 bit 1: octet cuối là `11000000` = 192, nên mask là `255.255.255.192`.

Để đổi một octet từ nhị phân sang thập phân, cộng các giá trị ứng với bit 1 trong dãy `128 64 32 16 8 4 2 1`. Ví dụ `11000000` = 128 + 64 = 192.

Với các prefix hay gặp ở octet cuối, bảng sau gần như là tất cả những gì cần nhớ:

| Prefix | Mask | Số địa chỉ mỗi mạng | Host dùng được | Bước nhảy |
| --- | --- | --- | --- | --- |
| `/24` | `255.255.255.0` | 256 | 254 | 256 |
| `/25` | `255.255.255.128` | 128 | 126 | 128 |
| `/26` | `255.255.255.192` | 64 | 62 | 64 |
| `/27` | `255.255.255.224` | 32 | 30 | 32 |
| `/28` | `255.255.255.240` | 16 | 14 | 16 |
| `/29` | `255.255.255.248` | 8 | 6 | 8 |
| `/30` | `255.255.255.252` | 4 | 2 | 4 |

**Host dùng được** luôn ít hơn số địa chỉ 2 đơn vị, vì mỗi mạng mất hai địa chỉ đặc biệt: **địa chỉ mạng** (host toàn bit 0, dùng để gọi tên cả mạng) và **địa chỉ broadcast** (host toàn bit 1, dùng để gửi cho mọi máy trong mạng). Công thức là $2^h - 2$, với $h$ là số bit host. **Bước nhảy** là khoảng cách giữa các mạng liên tiếp, sẽ dùng ở mục 5.

## 3. Hai máy có cùng mạng không?

Lấy địa chỉ IP **AND** với mask (bit nào của mask là 1 thì giữ nguyên, là 0 thì thành 0). Kết quả là địa chỉ mạng. Hai máy có cùng địa chỉ mạng thì cùng mạng con.

**Ví dụ với `/24`.** Mask `255.255.255.0` giữ nguyên ba octet đầu, xóa octet cuối.

- `192.168.10.25/24` → mạng `192.168.10.0`
- `192.168.10.80/24` → mạng `192.168.10.0` → **cùng mạng** với máy trên.
- `192.168.11.10/24` → mạng `192.168.11.0` → **khác mạng**.

**Ví dụ với `/26`.** Bước nhảy là 64, nên các mạng bắt đầu ở `.0`, `.64`, `.128`, `.192`. Địa chỉ `192.168.1.70/26` nằm giữa `.64` và `.127`, nên:

- Địa chỉ mạng: `192.168.1.64`
- Broadcast: `192.168.1.127`
- Host dùng được: `192.168.1.65` đến `192.168.1.126`

Cũng địa chỉ `192.168.1.70` nhưng với `/27` (bước nhảy 32) thì nó thuộc mạng `192.168.1.64/27`, broadcast `192.168.1.95`. Nghĩa là **cùng một địa chỉ IP, mask khác nhau thì mạng khác nhau**. Vì thế luôn viết mask kèm theo địa chỉ, đừng đoán mạng từ ba số đầu.

## 4. Gateway: cửa ra khỏi mạng

Khi một máy muốn gửi tới địa chỉ ở **mạng khác**, nó không gửi thẳng được mà phải đưa cho **gateway**, thường là cổng của router nối vào mạng đó. Vì máy phải gửi gói tin trực tiếp tới gateway, gateway **phải nằm cùng mạng con** với máy.

> Mẹo thực hành: ghi IP, mask và gateway của từng thiết bị lên sơ đồ trước khi đi dây.

Ví dụ hai LAN: `192.168.10.0/24` và `192.168.20.0/24`. Cổng router phía LAN thứ nhất là `192.168.10.1/24`, phía LAN thứ hai là `192.168.20.1/24`. PC ở LAN thứ nhất đặt gateway `192.168.10.1`, PC ở LAN thứ hai đặt gateway `192.168.20.1`. Hai máy trong cùng một mạng không được đặt trùng IP, nếu không sẽ xung đột địa chỉ.

## 5. Chia một dải thành nhiều mạng con

**Bài toán:** Có dải `192.168.10.0/24`, cần **6 mạng LAN**, mỗi mạng tối đa **30 máy**. Chia thế nào?

**Bước 1: Tính cần mượn bao nhiêu bit.** Phần host của `/24` có 8 bit. Ta "mượn" $n$ bit từ phần host để tạo thêm mạng, sẽ có $2^n$ mạng con.

- Mượn 2 bit: $2^2 = 4$ mạng, chưa đủ 6.
- Mượn 3 bit: $2^3 = 8$ mạng, đủ 6 và còn dư 2.

**Bước 2: Tính prefix mới.** Mỗi bit mượn cộng vào prefix: $24 + 3 = 27$, tức `/27`. Phần host còn $32 - 27 = 5$ bit, nên mỗi mạng có $2^5 = 32$ địa chỉ, trong đó $32 - 2 = 30$ host dùng được. Vậy `/27` đáp ứng đúng yêu cầu 30 máy mỗi mạng.

**Bước 3: Liệt kê các mạng.** Mask `/27` là `255.255.255.224`, bước nhảy là $256 - 224 = 32$. Các mạng con bắt đầu ở `.0`, `.32`, `.64`, ...:

| Mạng | Địa chỉ mạng | Host dùng được | Broadcast |
| --- | --- | --- | --- |
| 1 | `192.168.10.0/27` | `.1` – `.30` | `.31` |
| 2 | `192.168.10.32/27` | `.33` – `.62` | `.63` |
| 3 | `192.168.10.64/27` | `.65` – `.94` | `.95` |
| 4 | `192.168.10.96/27` | `.97` – `.126` | `.127` |
| 5 | `192.168.10.128/27` | `.129` – `.158` | `.159` |
| 6 | `192.168.10.160/27` | `.161` – `.190` | `.191` |
| 7 | `192.168.10.192/27` | `.193` – `.222` | `.223` |
| 8 | `192.168.10.224/27` | `.225` – `.254` | `.255` |

Dùng 6 mạng đầu, hai mạng cuối để dự phòng.

> Một số slide cũ viết "số mạng con = $2^n - 2$" vì ngày xưa bỏ subnet đầu tiên và cuối cùng. Với CIDR hiện nay, mượn 3 bit cho **đủ 8 mạng**, không phải 6. Công thức $2^h - 2$ chỉ áp dụng cho **số host dùng được** trong một mạng.

Khi cần các mạng có kích thước khác nhau (ví dụ LAN lớn và các đường nối giữa router chỉ cần 2 địa chỉ), người ta dùng **VLSM**: mỗi mạng chọn prefix riêng cho vừa đủ. Bài này chỉ chia đều để dễ làm quen.

## 6. Địa chỉ riêng và địa chỉ công cộng

Các bài thực hành dùng **địa chỉ riêng** (private), nằm trong ba dải: `10.0.0.0/8`, `172.16.0.0/12` và `192.168.0.0/16`. Các dải này dùng tự do trong mạng nội bộ, không cần xin cấp.

Địa chỉ riêng **không tự đi ra Internet được**. Muốn ra Internet, thiết bị ở biên mạng cần dịch địa chỉ riêng sang một địa chỉ công cộng; kỹ thuật này gọi là **NAT**.

Tài liệu cũ còn chia địa chỉ thành lớp A (`/8`), B (`/16`), C (`/24`), D (multicast) và E (dự trữ). Đây là cách phân loại lịch sử, giúp đọc tài liệu cũ. Khi làm bài, hãy luôn dựa vào mask ghi kèm địa chỉ.

## Những lỗi hay gặp

- **Quên mask.** Chỉ có địa chỉ mà không có mask thì không biết máy thuộc mạng nào.
- **Gateway khác mạng với máy.** Máy không gửi được tới một gateway nằm ngoài mạng của nó.
- **Đặt địa chỉ mạng hoặc broadcast cho một máy.** Ví dụ `192.168.10.0/24` hay `192.168.10.255/24` đều không dùng cho host.
- **Hai máy trùng IP.** Gây xung đột, một hoặc cả hai máy mất kết nối.

## Tóm tắt

- IP gồm phần mạng và phần host; **mask (hoặc prefix) cho biết chỗ cắt**.
- Mạng con dùng $2^h$ địa chỉ, trong đó $2^h - 2$ địa chỉ gán được cho máy.
- Hai máy cùng mạng khi IP AND mask cho cùng kết quả.
- Gateway phải cùng mạng với máy.
- Mượn $n$ bit host tạo được $2^n$ mạng con, mỗi mạng nhỏ đi tương ứng.

## Tự kiểm tra

1. `10.0.1.15/24` và `10.0.2.15/24` có cùng mạng con không?
2. Gateway `192.168.20.1` có phù hợp với PC `192.168.10.5/24` không? Vì sao?
3. Trong `172.16.8.0/26`, địa chỉ mạng, broadcast và số host dùng được là bao nhiêu?
4. Cần 6 LAN, mỗi LAN tối đa 30 máy. Vì sao `/27` phù hợp còn `/28` thì không?

**Đáp án.** (1) Không: với `/24`, mạng của máy đầu là `10.0.1.0` và của máy sau là `10.0.2.0`. (2) Không, vì gateway nằm ở mạng `192.168.20.0/24` còn PC ở mạng `192.168.10.0/24`, PC không gửi trực tiếp tới nó được. (3) Mạng `172.16.8.0`, broadcast `172.16.8.63`, có $2^6 - 2 = 62$ host dùng được (`172.16.8.1` đến `172.16.8.62`). (4) `/27` cho 8 mạng, mỗi mạng 30 host, đủ yêu cầu; `/28` có 16 mạng nhưng mỗi mạng chỉ 14 host dùng được, không đủ 30 máy.
