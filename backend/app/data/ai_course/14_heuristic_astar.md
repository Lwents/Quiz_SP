# Heuristic và A*: tìm hướng có triển vọng

**Mục tiêu:** Tính được `g(n)`, `h(n)` và `f(n)` trên một ví dụ, và hiểu vì sao A* cân bằng quãng đường đã đi với ước lượng quãng còn lại.

## Ôn lại kiến thức cần có

- **BFS và đồ thị có trọng số** (bài trước): BFS đếm số cạnh, còn khi các cạnh có chi phí khác nhau ta phải cộng chi phí.
- **Khoảng cách giữa hai điểm (Toán 10).** Từ $(0, 0)$ tới $(3, 4)$, đường chim bay dài $\sqrt{3^2 + 4^2} = 5$ theo định lý Pythagoras. Đường đi thật trên phố thường dài hơn đường chim bay.
- **Giá trị tuyệt đối** $|a - b|$ là khoảng cách giữa hai số trên trục số, luôn không âm. Ví dụ $|7 - 2| = 5$ và $|2 - 7| = 5$.
- **Tối thiểu (min):** chọn giá trị nhỏ nhất trong một nhóm số.
- **Ước lượng lạc quan** là ước lượng không lớn hơn giá trị thật (đoán ít hơn hoặc bằng thực tế).

## Từ dò từng nhánh sang dùng gợi ý

BFS biết một nút cách điểm xuất phát bao nhiêu **bước**, nhưng không biết nút nào đang **gần đích** hơn. Trong bản đồ lớn, ta có thể dùng thông tin ước lượng, như khoảng cách đường chim bay tới đích, để ưu tiên hướng có vẻ tốt. Ước lượng đó gọi là **heuristic**, thường ký hiệu $h(n)$.

Heuristic là một mẹo dẫn hướng được thiết kế từ hiểu biết về bài toán. Nó không phải đáp án chắc chắn và cũng không phải mô hình AI tự học trong mọi trường hợp. Ví dụ, khoảng cách đường chim bay tới trường không thể dài hơn con đường thực tế trên mặt đất, nên có thể dùng làm một ước lượng lạc quan.

## A* cộng hai loại thông tin

A* đánh giá một vị trí $n$ theo ba đại lượng:

```text
g(n) = chi phí thật đã đi từ điểm bắt đầu tới n
h(n) = chi phí còn lại được ước lượng từ n tới mục tiêu
f(n) = g(n) + h(n)
```

Mỗi lần, thuật toán **mở rộng nút có $f$ nhỏ nhất**. $g$ tránh chọn đường đã đi quá đắt; $h$ tránh khám phá mọi hướng như BFS.

### Ví dụ chọn đường từ S đến G

```text
S → A: tốn 1; A → G: tốn 100
S → B: tốn 5; B → G: tốn 5
h(A) = 1, h(B) = 5, h(G) = 0
```

Sau bước đầu (mở rộng `S`):

| Nút | `g`: đã tốn | `h`: còn ước lượng | `f = g + h` |
| ---: | ---: | ---: | ---: |
| A | 1 | 1 | 2 |
| B | 5 | 5 | 10 |

A* chạy từng bước như sau:

| Bước | Nút được mở rộng (f nhỏ nhất) | Phát hiện | Danh sách chờ sau bước đó |
| --- | --- | --- | --- |
| 1 | `S` | A có $f = 2$, B có $f = 10$ | A (2), B (10) |
| 2 | `A` ($f = 2$) | Đường tới G qua A tốn $1 + 100 = 101$ | B (10), G qua A (101) |
| 3 | `B` ($f = 10$) | Đường tới G qua B tốn $5 + 5 = 10$, tốt hơn 101 nên thay thế | G qua B (10) |
| 4 | `G` ($f = 10$) | Là mục tiêu, dừng | — |

Kết quả: đường **`S → B → G`** tốn 10, tốt hơn đường qua A (101). Nếu dừng đúng theo quy tắc A* với chi phí cạnh không âm và heuristic phù hợp, ta có đường rẻ nhất.

## So sánh A* với tham lam

Chiến lược **tham lam** chỉ nhìn $h(n)$: "trông có vẻ gần đích thì đi". A* nhìn cả $g(n) + h(n)$: "tổng chi phí đã trả cộng với dự tính còn lại là bao nhiêu?".

Trong ví dụ, đi tới A trông rất hứa hẹn vì $h(A) = 1$, nhưng con đường thực từ A đến G lại rất đắt. $g$ giúp A* tính đến khoản đã bỏ ra, và nhờ bước 3 nó quay lại thử B rồi tìm được đường rẻ hơn.

## Khi nào lời giải A* là đường rẻ nhất?

Để $h$ giúp tìm đường rẻ nhất, một điều kiện dễ hiểu là **không đánh giá quá cao** chi phí còn lại thật. Giá trị như thế gọi là heuristic **chấp nhận được** (*admissible*).

- Khoảng cách đường chim bay là 8 km trong khi đường bộ thật dài 10 km: ước lượng 8 km là lạc quan, **chấp nhận được**.
- Nếu nói 15 km thì có thể bỏ qua một con đường rẻ hơn vì tưởng nó không đáng xem, **không chấp nhận được**.

$h(n) = 0$ luôn là ước lượng không vượt quá chi phí thật; khi đó A* hành xử giống tìm kiếm chi phí đồng nhất. Heuristic tốt hơn có thể giảm số nút phải xem, nhưng cần đảm bảo đúng điều kiện của bài toán nếu cần cam kết đường tối ưu. Một heuristic quá cao đôi khi vẫn tìm được đường nhanh trong ứng dụng, nhưng không còn bảo đảm tối ưu chung.

## Ví dụ chọn khoảng cách trên lưới

Trên lưới chỉ đi ngang hoặc dọc và không có vật cản, từ ô $(2, 3)$ tới ô $(7, 5)$ cần ít nhất $|7 - 2| + |5 - 3| = 5 + 2 = 7$ bước. Đây là **khoảng cách Manhattan**. Nếu có tường, đường thật có thể dài hơn 7, nên phép tính vẫn là ước lượng lạc quan. Nếu được đi chéo, phải chọn heuristic phù hợp với các bước chéo.

## Những chỗ dễ nhầm

- **Nhầm $h$ với chi phí đã đi.** $h$ là phần còn lại **ước lượng**, $g$ là phần đã đi **thật**.
- **Chọn nút có $h$ nhỏ nhất** thay vì $f$ nhỏ nhất: đó là tham lam, không phải A*.
- **Heuristic đánh giá quá cao** làm mất bảo đảm tối ưu.
- **Tưởng $h$ luôn đúng.** Nó chỉ là một gợi ý.

## Tóm tắt

- $f(n) = g(n) + h(n)$; A* luôn mở rộng nút có $f$ nhỏ nhất.
- $g$: đã tốn thật; $h$: còn lại ước lượng.
- Heuristic chấp nhận được (không quá cao) cho phép A* tìm đường rẻ nhất.
- Khoảng cách Manhattan là ví dụ heuristic trên lưới đi ngang dọc.

## Tự kiểm tra

1. Một nút đã đi hết 4 phút; phần còn lại được ước lượng 6 phút. $f$ là bao nhiêu?
2. Một nút có ước lượng còn lại là 12 phút nhưng đường thật chỉ còn 8 phút. Heuristic này có chấp nhận được không?
3. Trên lưới đi ngang dọc, tính khoảng cách Manhattan từ ô $(1, 1)$ tới ô $(4, 5)$.

**Đáp án.** (1) $f = 4 + 6 = 10$ phút. (2) Không, vì ước lượng 12 phút lớn hơn chi phí thật 8 phút (đánh giá quá cao) và có thể làm mất bảo đảm tối ưu. (3) $|4 - 1| + |5 - 1| = 3 + 4 = 7$.

**Nguồn:** [Tìm kiếm có heuristic trong giáo trình CS188 của Berkeley](https://inst.eecs.berkeley.edu/~cs188/textbook/search/informed.html) và [lộ trình AI trên OLM](https://olm.vn/bg/tri-tue-nhan-tao).
