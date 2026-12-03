# Biểu diễn mã bằng đa thức và biến đổi PCM

**Mục tiêu:** Biểu diễn được một từ mã nhị phân bằng đa thức, và thực hiện các bước của PCM (lấy mẫu, lượng tử hóa, mã hóa) để tính số mẫu, số mức biên độ và số bit cần dùng.

## Ôn lại kiến thức cần có

- **Đa thức:** biểu thức như $x^3 + x + 1$, là tổng các lũy thừa của $x$ nhân với hệ số. Ở đây các hệ số chỉ là 0 hoặc 1.
- **Lũy thừa:** $x^0 = 1$, $x^1 = x$, $x^3 = x \cdot x \cdot x$.
- **Hàm bậc hai** (Toán 10): $f(t) = a t^2 + b t + c$. Ví dụ $f(t) = 0{,}2t^2 - 0{,}2t + 1$ có $f(2) = 0{,}8 - 0{,}4 + 1 = 1{,}4$.
- **Làm tròn đến một bội số:** làm tròn 1,15 đến bội của 1 cho 1; làm tròn 1,75 đến bội của 1 cho 2; làm tròn 1,4 đến bội của 0,5 cho 1,5.
- **Logarit cơ số 2:** số bit cần để biểu diễn $L$ giá trị khác nhau là $\lceil \log_2 L \rceil$.
- **MSB và LSB:** bit có trọng số lớn nhất (đứng ngoài cùng bên trái) và nhỏ nhất (ngoài cùng bên phải).

## Phương pháp đa thức

Phương pháp này dùng một **mô hình toán** để biểu diễn mã, đặc biệt là **mã vòng**. Từ mã $k$ bit $m_{k-1} m_{k-2} \dots m_2 m_1 m_0$ (từ trái sang phải là bit MSB đến LSB) được biểu diễn bằng đa thức:

$$f(x) = m_{k-1} x^{k-1} + m_{k-2} x^{k-2} + \dots + m_2 x^2 + m_1 x + m_0$$

Cách làm: đánh số các bit từ phải sang trái bắt đầu từ 0; mỗi bit bằng 1 ở vị trí $i$ cho một số hạng $x^i$ (vị trí 0 viết là 1, vị trí 1 viết là $x$); bit bằng 0 bị bỏ.

**Ví dụ.** Từ mã 1101001 có 7 bit, các vị trí từ 6 xuống 0:

| Vị trí | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bit | 1 | 1 | 0 | 1 | 0 | 0 | 1 |

Các bit bằng 1 ở vị trí 6, 5, 3, 0, nên $f(x) = x^6 + x^5 + x^3 + 1$.

**Đáp án các bài tập trong slide:**

| Từ mã nhị phân | Đa thức |
| --- | --- |
| 10001001 | $x^7 + x^3 + 1$ |
| 00111001 | $x^5 + x^4 + x^3 + 1$ |
| 101010001 | $x^8 + x^6 + x^4 + 1$ |
| 00001000 | $x^3$ |
| 11110000 | $x^7 + x^6 + x^5 + x^4$ |
| 1111101 | $x^6 + x^5 + x^4 + x^3 + x^2 + 1$ |
| 001101 | $x^3 + x^2 + 1$ |
| 101010 | $x^5 + x^3 + x$ |
| 1100101 | $x^6 + x^5 + x^2 + 1$ |

Chú ý các bit 0 đứng đầu như 00111001 chỉ làm đa thức bớt số hạng bậc cao, nên không xuất hiện trong kết quả.

## Biến đổi PCM

**PCM** (Pulse Code Modulation, điều chế xung mã) là cách biến tín hiệu tương tự thành dãy bit gồm ba bước:

1. **Lấy mẫu:** cứ sau một khoảng cách đều nhau (**chu kỳ lấy mẫu**) đo giá trị biên độ của tín hiệu một lần. Mỗi lần đo cho một **giá trị mẫu**.
2. **Lượng tử hóa:** các giá trị biên độ liên tục được **làm tròn** hoặc ánh xạ tới một tập hữu hạn các **mức biên độ** (mức lượng tử hóa). **Bước lượng tử** là khoảng cách giữa hai mức kề nhau. Ví dụ bước lượng tử là 1 thì các mức có thể là 1, 2, 3…
3. **Mã hóa:** mỗi mức được gán một từ mã nhị phân. Nếu có $L$ mức thì cần $\lceil \log_2 L \rceil$ bit.

Khái niệm đi kèm:

- **Biên độ của tín hiệu** là độ lớn của tín hiệu tại một thời điểm nhất định. Tại thời điểm $t$ thì biên độ là $f(t)$.
- **Số mẫu** trên đoạn $[a, b]$ với chu kỳ lấy mẫu $T_s$ là $\dfrac{b - a}{T_s} + 1$ (đếm cả hai đầu mút).

## Ví dụ với $f(t) = 0{,}2t^2 - 0{,}2t + 1$

Tín hiệu được cho bởi hàm $f(t) = 0{,}2t^2 - 0{,}2t + 1$, lấy mẫu trên đoạn $[1, 3]$ với bước lấy mẫu 0,5.

**Ví dụ 1: Có bao nhiêu giá trị mẫu?** Các thời điểm lấy mẫu: $1;\ 1{,}5;\ 2;\ 2{,}5;\ 3$, tức $(3 - 1)/0{,}5 + 1 = 5$ mẫu.

**Ví dụ 2: Có bao nhiêu giá trị biên độ?** Tính $f(t)$ tại từng thời điểm:

| $t$ | 1 | 1,5 | 2 | 2,5 | 3 |
| --- | --- | --- | --- | --- | --- |
| $f(t)$ | 1 | 1,15 | 1,4 | 1,75 | 2,2 |

Năm giá trị này đều khác nhau nên có **5 giá trị biên độ**. (Slide ghi nhầm giá trị thứ hai là 1,5; đúng là 1,15.)

**Ví dụ 3: Với bước lượng tử là 1, cần tối thiểu bao nhiêu bit mã hóa một mức?** Làm tròn các giá trị đến số nguyên gần nhất:

| $f(t)$ | 1 | 1,15 | 1,4 | 1,75 | 2,2 |
| --- | --- | --- | --- | --- | --- |
| Sau lượng tử hóa | 1 | 1 | 1 | 2 | 2 |

Chỉ còn hai mức khác nhau: 1 và 2. Số bit tối thiểu $= \lceil \log_2 2 \rceil = 1$ bit.

## Bài tập (slide) và lời giải

Tín hiệu $f(t) = 0{,}2t^2 - 0{,}2t + 1$ trên đoạn $[-3, 3]$.

**Bài 1: bước lấy mẫu 0,5 và bước lượng tử 0,5.** Số mẫu: $(3 - (-3))/0{,}5 + 1 = 13$. Giá trị $f(t)$:

| $t$ | $-3$ | $-2{,}5$ | $-2$ | $-1{,}5$ | $-1$ | $-0{,}5$ | 0 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| $f(t)$ | 3,4 | 2,75 | 2,2 | 1,75 | 1,4 | 1,15 | 1 |

| $t$ | 0,5 | 1 | 1,5 | 2 | 2,5 | 3 |
| --- | --- | --- | --- | --- | --- | --- |
| $f(t)$ | 0,95 | 1 | 1,15 | 1,4 | 1,75 | 2,2 |

Làm tròn đến bội của 0,5 (làm tròn lên khi đúng giữa hai mức): 3,4 thành 3,5; 2,75 thành 3,0; 2,2 thành 2,0; 1,75 thành 2,0; 1,4 thành 1,5; 1,15 thành 1,0; 1 thành 1,0; 0,95 thành 1,0. Các mức khác nhau là $\{1{,}0;\ 1{,}5;\ 2{,}0;\ 3{,}0;\ 3{,}5\}$, tức **5 mức**. Số bit tối thiểu $= \lceil \log_2 5 \rceil = \lceil 2{,}32 \rceil = $ **3 bit**. (Nếu làm tròn xuống khi đúng giữa hai mức thì vẫn được 5 mức và 3 bit.)

**Bài 2: bước lấy mẫu 1 và bước lượng tử 1.** Số mẫu $= (3 - (-3))/1 + 1 = 7$. Giá trị $f(t)$ tại $t = -3, -2, -1, 0, 1, 2, 3$ là $3{,}4;\ 2{,}2;\ 1{,}4;\ 1;\ 1;\ 1{,}4;\ 2{,}2$. Làm tròn đến số nguyên: $3;\ 2;\ 1;\ 1;\ 1;\ 1;\ 2$. Các mức khác nhau là $\{1, 2, 3\}$, tức **3 mức**. Số bit tối thiểu $= \lceil \log_2 3 \rceil = \lceil 1{,}58 \rceil = $ **2 bit**.

## Những chỗ dễ nhầm

- **Nhầm số mẫu với số mức.** Số mẫu do khoảng thời gian và bước lấy mẫu; số mức do việc làm tròn (bước lượng tử).
- **Quên cộng 1** khi đếm số mẫu trên đoạn kín.
- **Quên làm tròn lên** $\log_2 L$ khi $L$ không phải lũy thừa của 2.
- **Quên làm tròn trước** khi đếm số mức sau lượng tử hóa: phải làm tròn rồi mới loại các giá trị trùng.

## Tóm tắt

- Đa thức: các bit bằng 1 ở vị trí $i$ cho số hạng $x^i$.
- PCM gồm lấy mẫu, lượng tử hóa, mã hóa.
- Số mẫu $= (b - a)/T_s + 1$; số bit $= \lceil \log_2 L \rceil$ với $L$ là số mức.

## Tự kiểm tra

1. Biểu diễn 100110 bằng đa thức.
2. Lấy mẫu trên $[0, 4]$ với bước 0,5. Có bao nhiêu mẫu?
3. Sau lượng tử hóa còn 9 mức. Cần tối thiểu bao nhiêu bit để mã hóa một mức?

**Đáp án.** (1) Các bit bằng 1 ở vị trí 5, 2, 1 nên $x^5 + x^2 + x$. (2) $(4 - 0)/0{,}5 + 1 = 9$ mẫu. (3) $\lceil \log_2 9 \rceil = \lceil 3{,}17 \rceil = 4$ bit.
