# Tự thiết kế bài ba và bốn router

**Mục tiêu:** Lập được bảng địa chỉ, cấu hình và tự kiểm tra bài tập Tuần 3–4 mà không dùng trùng mạng con.

## Ôn lại kiến thức cần có

- **Mượn bit:** mượn $n$ bit từ phần host tạo ra $2^n$ mạng con; prefix tăng thêm $n$.
- **Số host dùng được** trong một mạng là $2^h - 2$, với $h$ là số bit host còn lại.
- **Bước nhảy** giữa các mạng là $256 - $ (giá trị octet cuối của mask). Ví dụ `/27` có mask `255.255.255.224` nên bước nhảy là $256 - 224 = 32$.
- Mỗi **LAN** là một mạng con, và mỗi **đường nối giữa hai router** cũng là một mạng con riêng.
- Cách cấu hình router, gán IP, `clock rate` và RIP đã làm ở bài *Kết nối ba router và học đường đi với RIP*.

## Hai đề bài được giao

1. Thiết lập mạng có **ba router và các PC**, chỉ lấy địa chỉ từ khối `195.10.10.0/24`.
2. Thiết lập mạng có **bốn router và các PC**, chỉ lấy địa chỉ từ khối `200.10.STT.0/24`; thay `STT` bằng số thứ tự được giảng viên quy định.

Các địa chỉ trên là yêu cầu của bài mô phỏng. Khi dựng hệ thống thật, phải dùng khối địa chỉ đã được cấp hợp lệ; tránh đưa các IP ví dụ này vào mạng đang vận hành.

Bài này chỉ hướng dẫn **cách thiết kế**. Ví dụ minh họa bên dưới dùng khối địa chỉ khác để bạn tự áp dụng vào đề của mình.

## Bước 1: Vẽ sơ đồ và đếm số mạng con

Vẽ các router và các đường nối, rồi đếm: **số mạng con = số LAN + số đường nối giữa các router**. Cách nối khác nhau cho số mạng khác nhau:

| Cách nối 4 router (mỗi router 1 LAN) | Số đường nối | Số mạng con cần |
| --- | --- | --- |
| Nối chuỗi R1–R2–R3–R4 | 3 | 4 + 3 = 7 |
| Nối vòng R1–R2–R3–R4–R1 | 4 | 4 + 4 = 8 |
| Nối đầy đủ (mỗi cặp một dây) | 6 | 4 + 6 = 10 |

Vì thế **không có một đáp án địa chỉ duy nhất** cho bài bốn router. Đáp án phụ thuộc vào sơ đồ bạn chọn.

## Bước 2: Chọn subnet mask

Tìm số bit mượn $n$ nhỏ nhất sao cho $2^n$ **không nhỏ hơn** số mạng cần dùng, và kiểm tra mỗi mạng còn đủ host cho LAN lớn nhất.

- Chuỗi hoặc vòng (7 hoặc 8 mạng): $2^3 = 8$ đủ, nên mượn 3 bit và dùng `/27` (30 host mỗi mạng).
- Nối đầy đủ (10 mạng): $2^3 = 8$ chưa đủ, cần $2^4 = 16$, nên mượn 4 bit và dùng `/28` (14 host mỗi mạng).

## Bước 3: Chia địa chỉ

Phân địa chỉ mạng theo bước nhảy của mask. **Ví dụ minh họa** (không phải đề của bạn) với khối `172.16.5.0/24`, bốn router nối vòng, mỗi router một LAN, dùng `/27`:

| Mạng | Dùng cho |
| --- | --- |
| 172.16.5.0/27 | LAN của R1 |
| 172.16.5.32/27 | Đường nối R1–R2 |
| 172.16.5.64/27 | LAN của R2 |
| 172.16.5.96/27 | Đường nối R2–R3 |
| 172.16.5.128/27 | LAN của R3 |
| 172.16.5.160/27 | Đường nối R3–R4 |
| 172.16.5.192/27 | LAN của R4 |
| 172.16.5.224/27 | Đường nối R4–R1 |

Tám mạng đã dùng hết khối `/24`, nên sơ đồ này không còn mạng dự phòng.

## Bước 4: Lập bảng cấu hình

Lập một bảng gồm đủ các cột sau cho **mọi** thiết bị và giao diện. Bảng này vừa là bản thiết kế, vừa là minh chứng nộp bài:

| Thiết bị | Cổng | IP | Mask | Gateway hoặc tuyến | Trạng thái up/down |
| --- | --- | --- | --- | --- | --- |
| PC1 | Eth0 | ... | ... | gateway của PC | ... |
| R1 | F0/1 | ... | ... | mạng nối trực tiếp | ... |

Giữ lại bốn thứ làm minh chứng: **sơ đồ**, **bảng địa chỉ**, **bảng định tuyến** (`show ip route`) và **kết quả ping**.

## Bước 5: Kiểm tra theo từng chặng

Đừng ping thẳng PC đầu tới PC cuối ngay. Kiểm tra theo thứ tự:

1. PC ping gateway của nó.
2. Kiểm tra hai đầu của **từng** liên kết router (ping qua lại).
3. Cuối cùng ping giữa các PC ở các LAN khác nhau.

Nếu một chiều đi được còn chiều về lỗi, kiểm tra tuyến chiều về và các khai báo RIP. Cách kiểm tra theo chặng giúp bạn biết **chính xác liên kết nào** hỏng.

## Những chỗ dễ nhầm

- **Quên đếm đường nối** giữa hai router.
- **Dùng trùng một mạng con** cho hai chỗ khác nhau.
- **Đặt địa chỉ mạng hoặc broadcast** cho thiết bị.
- **Chọn mask quá nhỏ**: số mạng đủ nhưng mỗi mạng không đủ host cho LAN lớn nhất.
- **Dùng khối địa chỉ khác** với khối đề yêu cầu (`195.10.10.0/24` hoặc `200.10.STT.0/24`).

## Tóm tắt

- Số mạng con = số LAN + số đường nối giữa các router.
- Chọn $n$ nhỏ nhất thỏa $2^n \ge$ số mạng cần dùng, rồi kiểm tra đủ host.
- Chia địa chỉ theo bước nhảy của mask và không dùng trùng mạng.
- Kiểm tra theo từng chặng và lưu đủ minh chứng.

## Tự kiểm tra

1. Bốn router nối chuỗi, mỗi router một LAN, chia từ khối `/24`. Cần bao nhiêu mạng con và dùng mask nào?
2. Nối đầy đủ bốn router (mỗi cặp một dây), mỗi router một LAN thì cần bao nhiêu mạng con?
3. Ping PC1 tới gateway được, ping tới PC ở LAN xa không được. Kiểm tra gì trước?

**Đáp án.** (1) Cần $4 + 3 = 7$ mạng. $2^3 = 8$ đủ nên mượn 3 bit, dùng `/27` (mask `255.255.255.224`). Nếu mỗi LAN không quá 14 máy thì `/28` cũng đủ mạng. (2) Có $4 + 6 = 10$ mạng, nên cần mượn 4 bit và dùng `/28`. (3) Kiểm tra các router ở giữa có tuyến tới LAN xa không, và LAN xa có tuyến ngược về LAN của PC1 không (chiều về).
