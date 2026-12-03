# Các phương pháp biểu diễn mã: liệt kê, ma trận và cây

**Mục tiêu:** Biết ba cách biểu diễn một bộ mã nhị phân, tính được độ dài từ mã theo phương pháp liệt kê, sinh được bộ mã từ ma trận sinh và vẽ được cây mã của một từ mã.

## Ôn lại kiến thức cần có

- **Hệ nhị phân:** mỗi chữ số chỉ là 0 hoặc 1. Dãy 3 bit có $2^3 = 8$ tổ hợp, từ 000 đến 111.
- **Logarit cơ số 2:** $\log_2 N$ là số bit cần để phân biệt $N$ khả năng. $\log_2 4 = 2$, $\log_2 8 = 3$. Với số không phải lũy thừa của 2, ta **làm tròn lên**: $\log_2 6 \approx 2{,}58$ nên cần 3 bit.
- **Phép cộng modulo 2 (XOR, ký hiệu $\oplus$):** $0 \oplus 0 = 0$, $0 \oplus 1 = 1$, $1 \oplus 0 = 1$, $1 \oplus 1 = 0$. Với dãy bit thì làm từng vị trí: $001 \oplus 010 = 011$.
- **Ma trận:** bảng số có hàng và cột; ma trận $3 \times 3$ có 3 hàng và 3 cột.
- **Cây:** một nút gốc ở trên cùng, từ mỗi nút có các nhánh đi xuống các nút con; nút không có con gọi là nút lá.

## Bài toán: gán mã nhị phân cho các tin

Một nguồn có một số **tin** (ký tự, ví dụ A, B, C, D…). Ta cần gán mỗi tin một dãy bit gọi là **từ mã**. Có ba cách biểu diễn bộ mã.

## Phương pháp liệt kê

**Ý tưởng:** liệt kê tất cả các tin của nguồn rồi gán cho mỗi tin một từ mã nhị phân có **độ dài cố định**. Nếu nguồn có $N$ tin khác nhau thì độ dài từ mã là:

$$k = \lceil \log_2 N \rceil$$

(ký hiệu $\lceil x \rceil$ là số nguyên nhỏ nhất không nhỏ hơn $x$).

**Ví dụ 1.** Nguồn có 4 tin A, B, C, D. Cần $\log_2 4 = 2$ bit:

| Tin | Từ mã |
| --- | --- |
| A | 00 |
| B | 01 |
| C | 10 |
| D | 11 |

**Ví dụ 2 (bài tập trong slide).** Nguồn có 6 ký tự A, B, C, D, E, F. $\log_2 6 \approx 2{,}58$, làm tròn lên được $k = 3$ bit. Mã hóa theo thứ tự nhị phân:

| Tin | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- |
| Từ mã | 000 | 001 | 010 | 011 | 100 | 101 |

Hai tổ hợp 110 và 111 chưa dùng. Với 3 bit ta có 8 tổ hợp nhưng chỉ cần 6, nên còn dư 2.

## Phương pháp ma trận

Nhận xét: trong một số bộ mã, có những từ mã là **tổ hợp tuyến tính** (cộng XOR) của các từ mã khác. Xét bộ mã 3 bit của 8 tin A đến H:

| Tin | A | B | C | D | E | F | G | H |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Từ mã | 000 | 001 | 010 | 011 | 100 | 101 | 110 | 111 |

Ta thấy:

- $D = B \oplus C$, vì $001 \oplus 010 = 011$.
- $F = B \oplus E$, vì $001 \oplus 100 = 101$.
- $G = C \oplus E$, vì $010 \oplus 100 = 110$.
- $H = B \oplus C \oplus E$, vì $001 \oplus 010 \oplus 100 = 111$.

Như vậy chỉ cần **ba từ mã cơ sở** B, C, E. Xếp chúng thành các hàng của một ma trận gọi là **ma trận sinh**:

$$G = \begin{pmatrix} 0 & 0 & 1 \\ 0 & 1 & 0 \\ 1 & 0 & 0 \end{pmatrix}$$

Mọi từ mã (kể cả từ mã 000 của A, ứng với "không chọn hàng nào") đều là tổng XOR của một số hàng của $G$. Với 3 hàng, ta có $2^3 = 8$ cách chọn nên sinh được đúng 8 từ mã. Ưu điểm: thay vì lưu cả 8 từ mã, chỉ cần lưu 3 hàng.

## Phương pháp cây

**Cây mã** (code tree) gồm:

- **Nút gốc** (root) ở trên cùng.
- **Nút nhánh** ở giữa.
- **Nút lá** (leaf) ở cuối.
- Mỗi **nhánh** mang một ký hiệu mã (với mã nhị phân là 0 hoặc 1). Một nhánh bắt đầu ở nút mức $i$ và kết thúc ở nút mức $i + 1$. Từ mỗi nút có tối đa $q$ nhánh (mã nhị phân thì $q = 2$).

**Từ mã** là dãy các ký hiệu trên các nhánh, đọc theo thứ tự từ nút gốc đi qua các nút nhánh tới nút lá.

**Ví dụ.** Bộ mã gồm các từ mã $00, 01, 10, 1101, 11001$. Quy ước nhánh trái là 0, nhánh phải là 1:

```text
                 gốc
               0/     \1
            (0)         (1)
          0/   \1     0/    \1
        [00]   [01] [10]    (11)
                              \0
                              (110)
                             0/   \1
                          (1100)  [1101]
                             \1
                           [11001]
```

Các nút lá ghi trong ngoặc vuông chính là các từ mã. Đọc từ mã 1101: từ gốc đi nhánh 1, nhánh 1, nhánh 0, nhánh 1 tới nút lá.

**Ví dụ chỉ một từ mã: 10100.** Cây chỉ có một đường duy nhất gồm 5 nhánh: phải (1), trái (0), phải (1), trái (0), trái (0).

Cây mã cho thấy ngay tính **không tiền tố**: nếu mọi từ mã đều ở nút lá thì không từ mã nào là phần đầu của từ mã khác, nên đọc dãy bit không bị nhập nhằng. Bộ mã ở ví dụ trên thỏa điều đó.

### Bài tập vẽ cây (slide)

Mỗi từ mã dưới đây là một đường từ gốc tới lá. Bảng cho biết dãy nhánh phải đi (T là trái, tức 0; P là phải, tức 1):

| Từ mã | Dãy nhánh từ gốc | Số nhánh |
| --- | --- | --- |
| 10001 | P, T, T, T, P | 5 |
| 00111001 | T, T, P, P, P, T, T, P | 8 |
| 101010001 | P, T, P, T, P, T, T, T, P | 9 |
| 00001000 | T, T, T, T, P, T, T, T | 8 |
| 11110000 | P, P, P, P, T, T, T, T | 8 |

Số nhánh của đường bằng độ dài từ mã.

## Những chỗ dễ nhầm

- **Quên làm tròn lên** khi tính $\log_2 N$ cho $N$ không phải lũy thừa của 2.
- **Nhầm phép XOR với phép cộng thường:** $1 \oplus 1 = 0$ chứ không phải 2.
- **Đọc ngược thứ tự bit trên cây:** từ mã đọc từ gốc xuống lá.
- **Quên rằng ma trận sinh chỉ cần các hàng cơ sở,** các từ mã còn lại sinh ra bằng XOR.

## Tóm tắt

- Phương pháp liệt kê: độ dài từ mã cố định $k = \lceil \log_2 N \rceil$.
- Phương pháp ma trận: sinh cả bộ mã từ vài hàng cơ sở bằng phép XOR.
- Phương pháp cây: mỗi từ mã là đường từ gốc tới lá; mã tiền tố có mọi từ mã ở lá.

## Tự kiểm tra

1. Một nguồn có 10 tin. Cần mã có độ dài cố định bao nhiêu bit?
2. Tính $0110 \oplus 1010$.
3. Vẽ đường cây cho từ mã 011 và cho biết số nhánh.

**Đáp án.** (1) $\lceil \log_2 10 \rceil = \lceil 3{,}32 \rceil = 4$ bit. (2) $0110 \oplus 1010 = 1100$. (3) Từ gốc đi trái (0), phải (1), phải (1): có 3 nhánh, nút lá cuối là từ mã 011.
