# Bài 26: SVD — tách ma trận thành các mẫu chính

**Mục tiêu:** Hiểu trực quan phân rã SVD, vai trò của giá trị suy biến và cách giữ thành phần lớn để tạo xấp xỉ gọn hơn.

## Ôn lại kiến thức cần có

- **Ma trận và nhân ma trận:** ma trận cỡ $m \times n$ có $m$ hàng, $n$ cột. Phép nhân ghép hàng với cột.
- **Ma trận chuyển vị** $V^\top$: đổi hàng thành cột.
- **Ma trận đường chéo:** chỉ có số trên đường chéo chính, còn lại bằng 0. Ví dụ $\begin{bmatrix} 3 & 0 \\ 0 & 1 \end{bmatrix}$.
- **Tổng bình phương các phần tử:** với ma trận $\begin{bmatrix} 3 & 1 \\ 1 & 3 \end{bmatrix}$ là $9 + 1 + 1 + 9 = 20$.
- **Hạng của ma trận:** số hướng độc lập. Ma trận có mọi hàng là bội của nhau có hạng 1.

## Tách một bảng số thành các hướng quan trọng

**Singular Value Decomposition (SVD)** viết một ma trận $A$ thành tích ba ma trận:

$$A = U \Sigma V^\top$$

Không cần thuộc mọi phép nhân ngay. Hãy hiểu vai trò: $V$ mô tả những mẫu hoặc hướng trong các cột, $\Sigma$ là ma trận đường chéo xếp độ mạnh của từng mẫu từ lớn tới nhỏ, $U$ cho biết mỗi hàng kết hợp các mẫu ấy ra sao.

Các số trên đường chéo $\Sigma$ gọi là **giá trị suy biến** (singular values). Giá trị lớn ứng với cấu trúc chiếm nhiều tín hiệu; giá trị nhỏ đóng góp ít hơn, đôi khi chủ yếu là nhiễu. Nếu giữ vài thành phần lớn nhất, ta được một **xấp xỉ hạng thấp**.

## Ví dụ 1: ma trận 2×2

Với $A = \begin{bmatrix} 3 & 1 \\ 1 & 3 \end{bmatrix}$, các giá trị suy biến là $4$ và $2$. Tổng bình phương chúng bằng $16 + 4 = 20$, đúng bằng tổng bình phương các phần tử của $A$.

Nếu chỉ giữ giá trị lớn nhất (4), xấp xỉ hạng 1 là:

$$\begin{bmatrix} 2 & 2 \\ 2 & 2 \end{bmatrix}$$

Phần giữ lại chiếm $16/20 = 80\%$ "năng lượng" (tổng bình phương). Ta đã bỏ hướng có độ lớn 2.

## Ví dụ 2: ma trận chéo

Với $A = \begin{bmatrix} 3 & 0 \\ 0 & 1 \end{bmatrix}$ các giá trị suy biến là $3$ và $1$. Giữ giá trị 3 cho xấp xỉ $\begin{bmatrix} 3 & 0 \\ 0 & 0 \end{bmatrix}$, giữ $9/10 = 90\%$ năng lượng.

## Ví dụ 3: ma trận hạng 1

Ma trận $\begin{bmatrix} 1 & 2 \\ 2 & 4 \\ 3 & 6 \end{bmatrix}$ có mọi hàng là bội của $[1, 2]$. Giá trị suy biến là $8{,}367$ và $0$: chỉ cần một thành phần để tái tạo chính xác. Thay vì 6 số, ta lưu một vector hàng và một vector hệ số.

## Ví dụ 4: bảng điểm người dùng–phim

Bốn người chấm ba phim (không có ô trống, để minh họa):

| | Phim A | Phim B | Phim C |
| --- | --- | --- | --- |
| Người 1 | 5 | 4 | 1 |
| Người 2 | 4 | 5 | 1 |
| Người 3 | 1 | 1 | 5 |
| Người 4 | 1 | 2 | 4 |

Có hai nhóm gu: nhóm thích A, B (người 1, 2) và nhóm thích C (người 3, 4). Giá trị suy biến là $10{,}07;\ 5{,}42;\ 1{,}14$. Tính phần năng lượng:

| Giữ | Năng lượng giữ lại |
| --- | --- |
| 1 thành phần | 76,7% |
| 2 thành phần | 99,0% |

Chỉ hai thành phần đã giữ 99% năng lượng, phù hợp với hai nhóm gu. Xấp xỉ hạng 2 cho người 1 là khoảng $[4{,}48;\ 4{,}52;\ 0{,}95]$ so với thật $[5, 4, 1]$; sai lệch lớn nhất trên cả bảng khoảng 0,52.

## Nén ảnh bằng xấp xỉ hạng thấp

Ảnh xám là một ma trận pixel. Giữ các thành phần lớn của SVD có thể tái tạo gần đúng cấu trúc chính với ít con số hơn. Giữ càng nhiều thành phần thì ảnh càng gần bản gốc nhưng càng tốn dữ liệu; giữ quá ít thì chi tiết bị nhòe hoặc mất.

Không có quy tắc "thành phần nhỏ là vô dụng" cho mọi bài. Chi tiết yếu vẫn có thể quan trọng, chẳng hạn một tín hiệu y tế nhỏ. Hãy xem mục tiêu, sai số tái tạo và tác động của phần bị bỏ.

## Liên hệ với hệ gợi ý

Ma trận người dùng–sản phẩm có thể có cấu trúc thấp chiều vì sở thích phụ thuộc vào ít yếu tố tiềm ẩn hơn số sản phẩm. SVD là phép phân rã đại số chuẩn. Matrix factorization cho hệ gợi ý học các vector gần tinh thần đó nhưng tối ưu trực tiếp trên các tương tác đã quan sát và thêm regularization; hai cách không luôn cho cùng nghiệm.

SVD chuẩn giả sử ma trận đã có đủ số. Ma trận xếp hạng thực tế có nhiều ô chưa từng được đánh giá, không thể tùy tiện coi chúng là 0. Cần mô hình dành cho quan sát thiếu hoặc matrix factorization tối ưu trên các tương tác đã biết.

## Những chỗ dễ nhầm

- **Điền 0 vào ô thiếu** rồi chạy SVD như thể đó là điểm thật.
- **Nghĩ thành phần nhỏ luôn là nhiễu.**
- **Nhầm giá trị suy biến với phần tử của ma trận gốc.**
- **Nhầm $V$ và $V^\top$** khi đọc kết quả thư viện (thư viện thường trả về $V^\top$).

## Tóm tắt

- $A = U\Sigma V^\top$; $\Sigma$ chứa các giá trị suy biến xếp giảm dần.
- Giữ $k$ giá trị lớn nhất cho xấp xỉ hạng $k$.
- Năng lượng giữ lại $= (\sum_{i \le k} \sigma_i^2) / (\sum_i \sigma_i^2)$.
- Ứng dụng: nén ảnh, tìm yếu tố ẩn; cần cẩn thận với giá trị thiếu.

## Tự kiểm tra

1. Trong $A = U\Sigma V^\top$, phần nào xếp độ mạnh các thành phần?
2. Nếu giữ ít thành phần hơn, dung lượng có thể giảm nhưng đổi lại điều gì?
3. Ma trận có giá trị suy biến $5, 2, 1$. Giữ hai thành phần đầu giữ bao nhiêu phần trăm năng lượng?

**Đáp án.** (1) Ma trận đường chéo $\Sigma$. (2) Mất một phần chi tiết trong xấp xỉ. (3) $(25 + 4)/(25 + 4 + 1) = 29/30 \approx 96{,}7\%$.

**Nguồn tham khảo:** [Bài 26 về Singular Value Decomposition](https://machinelearningcoban.com/).
