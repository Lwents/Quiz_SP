# Từ một khối /24 đến nhiều mạng /26

**Mục tiêu:** Chia đúng dải `192.168.1.0/24` cho hai LAN và đường nối giữa hai router trong bài của học phần.

## Ôn lại kiến thức cần có

- Địa chỉ IPv4 dài **32 bit**. Prefix `/24` nghĩa là 24 bit đầu là phần mạng, còn lại $32 - 24 = 8$ bit là phần host.
- Với $h$ bit host, một mạng có $2^h$ địa chỉ, trong đó $2^h - 2$ địa chỉ gán được cho thiết bị (trừ địa chỉ mạng và broadcast).
- **Mượn $n$ bit** từ phần host để chia thành $2^n$ mạng con. Mỗi bit mượn cộng thêm 1 vào prefix.
- Đổi nhị phân sang thập phân bằng dãy `128 64 32 16 8 4 2 1`. Ví dụ `11000000` là $128 + 64 = 192$.

## Bài toán

Bài thực hành hai router cần **ba mạng**: LAN của Router1, đường nối Router1–Router2, và LAN của Router2. Tất cả phải lấy từ khối `192.168.1.0/24`. Hãy chia khối này thế nào?

## Bước 1: Cần mượn bao nhiêu bit?

Một khối `/24` có $32 - 24 = 8$ bit host, tức $2^8 = 256$ địa chỉ. Ta cần ít nhất 3 mạng.

- Mượn 1 bit: $2^1 = 2$ mạng, chưa đủ 3.
- Mượn 2 bit: $2^2 = 4$ mạng, đủ 3 mạng và còn 1 mạng dự phòng.

Mượn **ít bit nhất mà vẫn đủ mạng** để mỗi mạng còn nhiều host nhất. Vậy mượn 2 bit và prefix mới là $24 + 2 = 26$, tức **`/26`**. Mỗi mạng còn $32 - 26 = 6$ bit host, nên có $2^6 = 64$ địa chỉ, trong đó **62 địa chỉ host** dùng được.

## Bước 2: Tính mask và bước nhảy

Mask `/26` có 26 bit 1. Octet cuối là `11000000`, bằng 192, nên mask là **`255.255.255.192`**. **Bước nhảy** giữa các địa chỉ mạng là $256 - 192 = 64$, nên bốn mạng bắt đầu tại `.0`, `.64`, `.128`, `.192`.

| Mạng | Địa chỉ host dùng được | Broadcast | Dùng cho |
| --- | --- | --- | --- |
| 192.168.1.0/26 | .1–.62 | .63 | LAN của R1 |
| 192.168.1.64/26 | .65–.126 | .127 | Kết nối R1–R2 |
| 192.168.1.128/26 | .129–.190 | .191 | LAN của R2 |
| 192.168.1.192/26 | .193–.254 | .255 | Dự phòng |

Quy tắc dễ nhớ cho mỗi mạng: **địa chỉ đầu là địa chỉ mạng, địa chỉ cuối là broadcast, ở giữa là host.**

## Bước 3: Gán địa chỉ theo sơ đồ hướng dẫn

| Thiết bị | Giao diện | IP / mask | Gateway |
| --- | --- | --- | --- |
| PC1 | — | `192.168.1.10/26` | `192.168.1.1` |
| R1 | F0/1 (hướng PC1) | `192.168.1.1/26` | — |
| R1 | S0/0 (hướng R2) | `192.168.1.65/26` | — |
| R2 | S0/1 (hướng R1) | `192.168.1.66/26` | — |
| R2 | F0/0 (hướng PC2) | `192.168.1.130/26` | — |
| PC2 | — | `192.168.1.150/26` | `192.168.1.130` |

## Theo dõi một lần ping

Khi PC1 ping `192.168.1.150`:

1. PC1 lấy IP đích AND với mask `/26`. Địa chỉ `.150` nằm trong khoảng `.128`–`.191` nên thuộc mạng `.128`, khác mạng `.0` của PC1.
2. Vì khác mạng, PC1 gửi khung cho gateway R1 `192.168.1.1`.
3. R1 biết mạng `.64` (nối trực tiếp qua S0/0) nhưng **chưa tự biết** LAN `.128` ở sau R2. RIP hoặc một tuyến tĩnh sẽ bổ sung thông tin này.
4. Phản hồi từ PC2 cũng cần đường về: R2 phải có tuyến tới LAN `.0` của PC1. Thiếu tuyến chiều về thì ping vẫn thất bại.

## Những chỗ dễ nhầm

- **Đếm thiếu mạng.** Đường nối giữa hai router **cũng là một mạng riêng**, không được quên khi đếm.
- **Dùng địa chỉ mạng hoặc broadcast cho thiết bị.** Ví dụ `192.168.1.127` là broadcast của mạng `.64/26`, không đặt cho cổng router.
- **Gateway ở mạng khác.** PC2 thuộc `.128/26` nên không thể đặt gateway `192.168.1.1` (thuộc `.0/26`).
- **Nhầm bước nhảy.** Với `/26` bước nhảy là 64, không phải 62.

## Tóm tắt

- Đếm số mạng cần dùng, tìm số bit mượn nhỏ nhất $n$ sao cho $2^n$ đủ số mạng.
- Prefix mới = prefix cũ + $n$; số host mỗi mạng = $2^{32 - \text{prefix}} - 2$.
- Mask `/26` là `255.255.255.192`, các mạng bắt đầu cách nhau 64.
- Thiết bị muốn nói chuyện qua mạng khác phải có gateway đúng và tuyến đủ cả hai chiều.

## Tự kiểm tra

1. `192.168.1.66/26` thuộc mạng nào?
2. `192.168.1.127` có gán cho giao diện router được không? Vì sao?
3. Vì sao PC `192.168.1.150/26` không thể đặt gateway `192.168.1.1`?
4. Nếu cần 5 mạng thay vì 3, phải mượn mấy bit và prefix mới là gì?

**Đáp án.** (1) Mạng `192.168.1.64/26`, vì `.66` nằm trong khoảng `.64`–`.127`. (2) Không, vì `.127` là địa chỉ broadcast của mạng `.64/26`. (3) PC thuộc mạng `.128/26`, còn `192.168.1.1` thuộc mạng `.0/26`; gateway phải cùng mạng với PC. (4) Mượn 3 bit vì $2^2 = 4$ chưa đủ 5 còn $2^3 = 8$ đủ; prefix mới là $24 + 3 = 27$, tức `/27`.
