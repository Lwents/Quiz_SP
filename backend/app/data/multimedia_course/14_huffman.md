# Thuật toán Huffman: nén dữ liệu bằng mã có độ dài thay đổi

**Mục tiêu:** Thực hiện được mã hóa Huffman cho một bảng tần suất, giải mã một dãy bit, và tính được độ dài trung bình, entropy và hiệu suất của bộ mã.

## Ôn lại kiến thức cần có

- **Tần suất và xác suất:** nếu một ký tự xuất hiện 17 lần trong 100 ký tự thì tần suất là $17/100 = 0{,}17$.
- **Trung bình có trọng số:** độ dài trung bình $= \sum p_i l_i$, với $p_i$ là xác suất và $l_i$ là độ dài từ mã.
- **Logarit cơ số 2:** $\log_2 4 = 2$, $\log_2 8 = 3$; $\log_2 0{,}25 = -2$. Số bit cần để phân biệt $N$ khả năng ngang nhau là $\log_2 N$.
- **Cây nhị phân** (bài *Các phương pháp biểu diễn mã*): mỗi từ mã là đường từ gốc tới lá, nhánh trái là 0, nhánh phải là 1.
- **Mã tiền tố:** không từ mã nào là phần đầu của từ mã khác, nhờ đó giải mã không nhập nhằng.

## Ý tưởng

Trong một văn bản, các chữ cái không xuất hiện đều nhau: chữ "e" gặp rất nhiều, chữ "q" rất ít. Nếu dùng **mã độ dài cố định** thì tốn bằng nhau cho mọi chữ. **Mã Huffman** (David A. Huffman) là thuật toán mã hóa dùng để **nén dữ liệu**: dựa trên **bảng tần suất** xuất hiện của các ký tự, nó xây dựng một bộ mã nhị phân sao cho **tổng số bit sau khi mã hóa là nhỏ nhất**. Ký tự xuất hiện nhiều được mã ngắn, ký tự hiếm được mã dài.

## Thuật toán

1. Lập danh sách các ký tự cùng tần suất; mỗi ký tự là một nút.
2. Lấy **hai nút có tần suất nhỏ nhất**, gộp thành một nút cha có tần suất bằng tổng hai nút.
3. Đưa nút cha trở lại danh sách.
4. Lặp lại bước 2 và 3 cho tới khi chỉ còn một nút (gốc).
5. Gán nhánh 0 và 1 cho hai nhánh ở mỗi nút; mã của một ký tự là dãy nhánh từ gốc tới ký tự đó.

## Ví dụ trong slide

Cho tập năm ký tự A, B, C, D, E với tần suất:

| Ký tự | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| Số lần | 17 | 12 | 12 | 27 | 32 |
| Tần suất | 0,17 | 0,12 | 0,12 | 0,27 | 0,32 |

**Yêu cầu:** (a) mã hóa Huffman, (b) tính hiệu suất mã.

### (a) Xây cây

| Bước | Hai nút nhỏ nhất | Gộp thành | Danh sách còn lại |
| --- | --- | --- | --- |
| 1 | B (12) và C (12) | BC (24) | A 17, BC 24, D 27, E 32 |
| 2 | A (17) và BC (24) | ABC (41) | ABC 41, D 27, E 32 |
| 3 | D (27) và E (32) | DE (59) | ABC 41, DE 59 |
| 4 | ABC (41) và DE (59) | Gốc (100) | Gốc 100 |

Cây thu được (nhánh trái 0, nhánh phải 1):

```text
                    gốc (100)
                  0/          \1
             ABC (41)          DE (59)
            0/      \1        0/      \1
          [A]      BC (24)   [D]     [E]
                  0/    \1
                [B]     [C]
```

Các mã:

| Ký tự | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| Mã | 00 | 010 | 011 | 10 | 11 |
| Độ dài | 2 | 3 | 3 | 2 | 2 |

Ký tự D và E xuất hiện nhiều nhất nhưng A có tần suất 0,17 cao hơn B và C, nên A được mã ngắn hơn B và C.

### (b) Hiệu suất mã

**Độ dài trung bình** $\bar L$ (bit trên ký tự):

$$\bar L = 0{,}17 \times 2 + 0{,}12 \times 3 + 0{,}12 \times 3 + 0{,}27 \times 2 + 0{,}32 \times 2 = 2{,}24\ \text{bit}$$

So với mã độ dài cố định: 5 ký tự cần $\lceil \log_2 5 \rceil = 3$ bit, nên Huffman tiết kiệm $1 - 2{,}24/3 \approx 25{,}3\%$.

**Entropy** $H$ là độ dài trung bình **nhỏ nhất có thể** (về mặt lý thuyết):

$$H = -\sum p_i \log_2 p_i \approx 2{,}2048\ \text{bit}$$

**Hiệu suất mã** là tỷ số giữa entropy và độ dài trung bình:

$$\eta = \frac{H}{\bar L} = \frac{2{,}2048}{2{,}24} \approx 0{,}984 = 98{,}4\%$$

Hiệu suất gần 100% nghĩa là bộ mã dùng gần đúng số bit tối thiểu cần thiết.

## Giải mã

Vì Huffman là mã tiền tố nên đọc dãy bit từ trái sang phải, cứ gặp một từ mã hoàn chỉnh thì ghi nhận ký tự rồi bắt đầu lại từ gốc.

Ví dụ giải mã dãy **0001010** với bộ mã ở trên: 00 (A), 010 (B), 10 (D). Kết quả: **ABD**. Không có cách đọc nào khác vì không từ mã nào là phần đầu của từ mã khác.

## Bài tập tự làm (có đáp án)

Cho sáu ký tự với tần suất (số lần): A 5, B 9, C 12, D 13, E 16, F 45. Tổng 100.

Gộp lần lượt: A (5) với B (9) thành 14; C (12) với D (13) thành 25; 14 với E (16) thành 30; 25 với 30 thành 55; F (45) với 55 thành 100. Một bộ mã thu được (nhánh trái 0, nhánh phải 1, F ở nhánh trái của gốc):

| Ký tự | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- |
| Mã | 1100 | 1101 | 100 | 101 | 111 | 0 |

Độ dài trung bình $\bar L = (5 \times 4 + 9 \times 4 + 12 \times 3 + 13 \times 3 + 16 \times 3 + 45 \times 1)/100 = 2{,}24$ bit; entropy khoảng 2,22 bit; hiệu suất khoảng 99,1%.

Khi có hai nút cùng tần suất, ta có thể gộp theo thứ tự khác nhau và được cây khác nhau nhưng **độ dài trung bình vẫn như nhau**. Vì vậy đáp án mã của bạn có thể khác chút ít so với bài giải mà vẫn đúng, miễn là độ dài trung bình bằng nhau.

## Những chỗ dễ nhầm

- **Gộp sai nút.** Luôn chọn **hai nút nhỏ nhất** trong danh sách hiện tại, kể cả nút vừa tạo.
- **Nhầm độ dài trung bình với entropy.** Độ dài trung bình là của bộ mã bạn dựng; entropy là cận dưới lý thuyết.
- **Quên nhân tần suất với độ dài** khi tính $\bar L$.
- **Tưởng bộ mã duy nhất.** Có thể có nhiều bộ mã Huffman tương đương khi có tần suất bằng nhau.
- **Quên rằng mã Huffman là mã tiền tố,** nên giải mã không cần dấu phân cách.

## Tóm tắt

- Huffman dựa trên bảng tần suất, cho ký tự nhiều mã ngắn và ký tự hiếm mã dài.
- Xây cây bằng cách liên tiếp gộp hai nút có tần suất nhỏ nhất.
- $\bar L = \sum p_i l_i$; entropy $H = -\sum p_i \log_2 p_i$; hiệu suất $\eta = H / \bar L$.
- Mã Huffman là mã tiền tố nên giải mã duy nhất.

## Tự kiểm tra

1. Với tần suất A 0,5; B 0,25; C 0,25, hãy lập mã Huffman và tính độ dài trung bình.
2. Giải mã dãy bit 110010 theo bộ mã A là 0, B là 10, C là 11.
3. Vì sao ký tự có tần suất cao được gán mã ngắn?

**Đáp án.** (1) Gộp B và C thành 0,5; rồi gộp với A thành 1. Một bộ mã: A là 0, B là 10, C là 11. $\bar L = 0{,}5 \times 1 + 0{,}25 \times 2 + 0{,}25 \times 2 = 1{,}5$ bit. (2) Đọc từ trái sang phải: 11 (C), 0 (A), 0 (A), 10 (B). Kết quả: CAAB. (3) Vì ký tự xuất hiện càng nhiều thì mã ngắn càng tiết kiệm nhiều bit tổng cộng, làm độ dài trung bình nhỏ nhất.
