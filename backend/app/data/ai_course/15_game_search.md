# Minimax: máy chọn nước đi trong trò chơi

**Mục tiêu:** Đọc được cây trò chơi, phân biệt lượt MAX với lượt MIN và tính được nước đi an toàn bằng minimax.

## Ôn lại kiến thức cần có

- **Cây** là một đồ thị đặc biệt có một nút gốc ở trên cùng, mỗi nút có các nút con ở dưới. Nút không có con gọi là **nút lá**.
- **Max và min:** $\max(3, 2) = 3$ là số lớn nhất, $\min(3, 5) = 3$ là số nhỏ nhất. Lấy max hoặc min của một nhóm số cũng làm tương tự.
- **Lũy thừa.** $b^d$ nghĩa là nhân $b$ với chính nó $d$ lần. Ví dụ $3^4 = 3 \times 3 \times 3 \times 3 = 81$.
- **Trò chơi hai người luân phiên, đối kháng:** một người thắng thì người kia thua (cờ caro, cờ vua, cờ tướng).
- **BFS/DFS và A*** (hai bài trước): ta đã biết khám phá các trạng thái nối với nhau.

## Vì sao trò chơi cần cách tìm kiếm khác?

Trong tìm đường, ta thường giả sử lối đi vẫn ở đó khi đang chọn hướng. Trong cờ caro hay cờ vua, **đối thủ sẽ chọn nước đi để làm hỏng kế hoạch của ta**. Một nước đi tốt không chỉ đem lại lợi ích nếu đối thủ đứng yên; nó cần còn tốt sau phản ứng hợp lý của đối thủ.

Ta biểu diễn trò chơi thành **cây**:

- Nút gốc là bàn cờ hiện tại.
- Nhánh là một nước đi hợp lệ.
- Nút kế tiếp là trạng thái bàn cờ sau nước đi.
- Nút lá là trạng thái kết thúc hoặc trạng thái ta tạm đánh giá.

Hệ thống cần biết luật sinh nước đi, lúc nào trò chơi kết thúc và giá trị của kết quả. Ví dụ thắng $+1$, hòa $0$, thua $-1$ từ góc nhìn của người chơi đang được mô hình hóa.

## MAX chọn lợi ích, MIN chống lại

Giả sử đến lượt ta (**MAX**), sau đó đối thủ (**MIN**) được đi. Ta có hai lựa chọn A và B. Điểm ở dưới là kết quả cuối cùng đối với ta:

```text
                 MAX
                /   \
             A /     \ B
              MIN    MIN
             /  \    /  \
            3    5  2    9
```

- Nếu ta chọn A, đối thủ chọn kết quả thấp hơn cho ta: $\min(3, 5) = 3$.
- Nếu chọn B, đối thủ chọn $\min(2, 9) = 2$.
- Ta giả sử đối thủ cũng chơi có lý trí, nên MAX chọn kết quả lớn hơn giữa hai lựa chọn: $\max(3, 2) = 3$.

Nước A là lựa chọn **minimax**: nó đảm bảo cho ta ít nhất 3 điểm dù đối thủ đáp trả khéo thế nào.

Quy tắc tính lặp lại từ các lá lên trên:

```text
Nút MAX: lấy giá trị lớn nhất của các con.
Nút MIN: lấy giá trị nhỏ nhất của các con.
```

`MAX` và `MIN` là góc nhìn trong phép tính; không nhất thiết là tên thật của người chơi. Nếu cả hai người đều có lợi ích riêng hoặc luật tính điểm khác, cần định nghĩa giá trị cho đúng.

### Ví dụ có ba lựa chọn

Cây có ba nước đi A, B, C của MAX; sau mỗi nước, MIN chọn một trong ba lá:

| Nước của MAX | Ba kết quả MIN có thể chọn | MIN chọn (giá trị nhỏ nhất) |
| --- | --- | --- |
| A | 3, 12, 8 | 3 |
| B | 2, 4, 6 | 2 |
| C | 14, 5, 2 | 2 |

MAX chọn lớn nhất trong $\{3, 2, 2\}$, tức **3**, nên nước đi minimax là **A**. Lưu ý C có kết quả 14 nhưng MIN sẽ không để ta có 14: họ chọn 2.

## Khi cây quá lớn

Số trạng thái tăng rất nhanh theo số nước đi. Nếu mỗi lượt có trung bình $b$ lựa chọn và nhìn trước $d$ lượt, lượng nút có thể cỡ $b^d$. Trong cờ vua, mỗi lượt khoảng 35 nước đi hợp lệ:

| Nhìn trước $d$ lượt | Số nút xấp xỉ $35^d$ |
| --- | --- |
| 4 | khoảng 1,5 triệu |
| 10 | khoảng $2{,}8 \times 10^{15}$ |

Trò chơi thật không thể tính hết cây. Một số cách giảm việc:

1. Chỉ tìm tới độ sâu giới hạn.
2. Dùng **hàm đánh giá** để chấm trạng thái chưa kết thúc, ví dụ lợi thế quân cờ hoặc số ô thắng tiềm năng.
3. Dùng **alpha-beta pruning** (cắt tỉa) để bỏ các nhánh chắc chắn không thể đổi quyết định.

### Alpha-beta trên ví dụ ba lựa chọn

- Xét A: ba lá 3, 12, 8, nên giá trị A là 3. MAX đã đảm bảo được ít nhất 3.
- Xét B: lá đầu tiên là 2. MIN sẽ chọn giá trị không quá 2, mà MAX đã có 3 từ A, nên MAX chắc chắn không chọn B. **Hai lá còn lại của B (4 và 6) không cần xét.**
- Xét C: lá 14, rồi 5, rồi 2. Giá trị của C là 2, vẫn không tốt hơn A.

Cắt nhánh này **giữ nguyên quyết định minimax** (vẫn chọn A) nhưng chỉ phải xét 7 trong 9 lá. Cây càng lớn thì việc cắt tỉa càng tiết kiệm.

## Ví dụ đời thường

Khi chọn một nước cờ, hãy nghĩ: "Nếu mình đi nước này, đối thủ có phản ứng nào tệ nhất cho mình? Trong các phản ứng đó, nước nào vẫn giúp mình có kết quả tốt nhất?". Đó là tinh thần minimax. Nếu chỉ chọn nước có vẻ hay nhất ngay lúc này mà không xem phản ứng của đối thủ, hệ thống có thể bỏ sót một đòn bắt buộc.

## Giới hạn của mô hình

Minimax không tự làm cho chương trình hiểu luật hay hiểu con người. Chất lượng phụ thuộc vào luật được mã hóa, số lượt nhìn trước và hàm đánh giá. Nếu hàm đánh giá thiên lệch, chương trình có thể chọn quyết định tối ưu theo điểm số sai ấy. Với trò chơi có ngẫu nhiên như tung xúc xắc, cần thêm xác suất của các kết quả ngẫu nhiên, thường dùng biến thể **expectiminimax**.

## Những chỗ dễ nhầm

- **Lấy max ở cả hai tầng.** Tầng của đối thủ (MIN) phải lấy giá trị nhỏ nhất.
- **Chọn nước có lá đẹp nhất** mà quên đối thủ sẽ chọn lá xấu nhất cho mình.
- **Tưởng cắt tỉa làm đổi kết quả.** Alpha-beta chỉ bỏ những nhánh chắc chắn không ảnh hưởng quyết định.
- **Coi MAX và MIN là tên cố định của hai người.** Chúng là vai trò trong phép tính.

## Tóm tắt

- Cây trò chơi: gốc là trạng thái hiện tại, nhánh là nước đi, lá là kết quả.
- Minimax: nút MAX lấy giá trị lớn nhất của các con, nút MIN lấy giá trị nhỏ nhất.
- Cây tăng nhanh như $b^d$, nên cần giới hạn độ sâu, hàm đánh giá và alpha-beta.
- Chất lượng phụ thuộc luật, độ sâu và hàm đánh giá.

## Tự kiểm tra

1. Ở nút MIN có hai lựa chọn điểm $-1$ và $4$. Đối thủ sẽ chọn điểm nào cho MAX?
2. Nếu MAX có các phương án bảo đảm lần lượt $-1$ và $0$, MAX chọn phương án nào?
3. Một nút MAX có hai con MIN, lần lượt có lá $(6, 9)$ và $(7, 2)$. Giá trị của nút MAX là bao nhiêu?

**Đáp án.** (1) $-1$, vì MIN chọn giá trị thấp hơn. (2) Phương án $0$, vì MAX chọn giá trị lớn hơn. (3) Con thứ nhất có $\min(6, 9) = 6$, con thứ hai có $\min(7, 2) = 2$; nút MAX lấy $\max(6, 2) = 6$.

**Nguồn:** [Trò chơi đối kháng trong giáo trình CS188 của Berkeley](https://inst.eecs.berkeley.edu/~cs188/textbook/games/games.html) và [lộ trình AI trên OLM](https://olm.vn/bg/tri-tue-nhan-tao).
