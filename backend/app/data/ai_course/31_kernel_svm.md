# Bài 21: Kernel SVM cho ranh giới cong

**Mục tiêu:** Hiểu ý tưởng ánh xạ dữ liệu sang không gian mới, kernel trick và hai tham số cần để ý khi dùng kernel RBF.

## Ôn lại kiến thức cần có

- **Tích vô hướng:** $a \cdot b = a_1 b_1 + a_2 b_2$; càng cùng hướng thì càng lớn.
- **Khoảng cách Euclid:** $d^2 = (a_1 - b_1)^2 + (a_2 - b_2)^2$.
- **Hàm mũ:** $e^0 = 1$; $e^{-x}$ giảm về 0 khi $x$ tăng. Ví dụ $e^{-1} \approx 0{,}368$.
- **Biên tuyến tính:** đường thẳng chỉ tách được dữ liệu "tách thẳng" (bài SVM, soft margin).
- **Siêu tham số:** $C$ và $\gamma$ do ta chọn bằng validation, không do thuật toán học ra.

## Khi đường thẳng không đủ

Nếu điểm đỏ bao thành vòng quanh điểm xanh, không có một đường thẳng nào chia hai lớp hoàn hảo. Ta có thể tạo đặc trưng mới giúp hình dạng đó dễ tách hơn. Ví dụ khoảng cách tới tâm: điểm trong vòng có khoảng cách nhỏ, điểm ngoài vòng có khoảng cách lớn.

Vấn đề là số chiều mới có thể rất lớn. **Kernel trick** cho phép thuật toán dùng phép đo độ giống nhau giữa hai điểm như thể đã ánh xạ chúng sang không gian mới, mà không cần tính và lưu từng tọa độ mới.

## Ví dụ XOR: thêm một cách nhìn

Bốn điểm có hai đầu vào nhị phân tạo bài toán XOR:

| $(x_1, x_2)$ | Lớp |
| --- | --- |
| $(0, 0)$ | 0 |
| $(0, 1)$ | 1 |
| $(1, 0)$ | 1 |
| $(1, 1)$ | 0 |

Hai điểm lớp 1 nằm chéo nhau, hai điểm lớp 0 cũng chéo nhau, nên một đường thẳng không tách sạch. Chạy SVM tuyến tính trên bốn điểm này chỉ đúng 2 trong 4 điểm (độ chính xác 50%), còn SVM kernel RBF ($\gamma = 1$) phân loại đúng cả 4 (100%).

Có thể thấy lý do bằng cách tạo đặc trưng mới $z = (x_1 - x_2)^2$:

| $(x_1, x_2)$ | $z$ | Lớp |
| --- | --- | --- |
| $(0, 0)$ | 0 | 0 |
| $(1, 1)$ | 0 | 0 |
| $(0, 1)$ | 1 | 1 |
| $(1, 0)$ | 1 | 1 |

Trên trục $z$, chỉ cần ngưỡng 0,5 là tách được hai nhóm.

## Kernel là thước đo độ giống

Với SVM, hàm kernel thay tích vô hướng giữa hai điểm bằng một phép tính khác:

- **Kernel tuyến tính:** $k(a, b) = a \cdot b$, cho biên thẳng.
- **Kernel đa thức:** tạo ảnh hưởng của các tổ hợp bậc cao.
- **Kernel RBF:** $k(a, b) = e^{-\gamma \|a - b\|^2}$, cho biên cong linh hoạt.

RBF bằng 1 khi hai điểm trùng nhau và nhỏ dần khi chúng xa. Ta có thể nghĩ nó hỏi: "Hai mẫu này giống nhau tới mức nào?".

Với bốn điểm XOR, khoảng cách bình phương giữa hai điểm kề nhau (như $(0,0)$ và $(0,1)$) là $d^2 = 1$, giữa hai điểm chéo nhau là $d^2 = 2$. Giá trị kernel:

| $\gamma$ | $k$ khi $d^2 = 1$ | $k$ khi $d^2 = 2$ |
| --- | --- | --- |
| 0,5 | 0,607 | 0,368 |
| 1 | 0,368 | 0,135 |
| 5 | 0,0067 | 0,0000454 |

Khi $\gamma = 5$, hai điểm cách nhau chỉ 1 đơn vị đã gần như "không biết nhau" (độ giống 0,0067): ảnh hưởng của mỗi điểm rất cục bộ.

## RBF có thể quá đơn giản hoặc quá uốn lượn

- **$\gamma$ nhỏ:** ảnh hưởng của một mẫu lan xa, ranh giới mượt hơn, có thể quá đơn giản.
- **$\gamma$ lớn:** mỗi điểm chỉ ảnh hưởng vùng rất gần, ranh giới uốn quanh từng điểm và dễ overfit.
- **$C$:** vẫn điều chỉnh mức phạt lỗi train như bài soft margin.

Hai tham số tương tác, nên thử chúng bằng validation hoặc cross-validation thay vì chỉnh theo test. Chuẩn hóa đặc trưng trước khi dùng RBF vì khoảng cách phụ thuộc thang đo.

Kernel giúp biểu diễn linh hoạt nhưng có thể tốn thời gian và bộ nhớ khi số mẫu lớn. Trước khi dùng, hãy so với mô hình tuyến tính đơn giản để biết độ phức tạp tăng có đem lại ích lợi đo được không.

## Những chỗ dễ nhầm

- **Tưởng kernel tạo ra đặc trưng mới thật sự.** Nó chỉ tính độ giống như thể đã có đặc trưng mới.
- **Nhầm $\gamma$ lớn với ranh giới mượt.** $\gamma$ lớn thì ranh giới gập ghềnh.
- **Quên chuẩn hóa** trước khi dùng RBF.
- **Chỉnh $C$, $\gamma$ trên tập test.**

## Tóm tắt

- Kernel cho phép SVM tạo ranh giới cong mà không tính tường minh không gian mới.
- RBF: $k(a, b) = e^{-\gamma\|a-b\|^2}$, đo độ giống giảm theo khoảng cách.
- $\gamma$ lớn dễ overfit; $\gamma$ nhỏ dễ quá đơn giản; $C$ là mức phạt lỗi.
- XOR không tách được bằng đường thẳng nhưng tách được với RBF.

## Tự kiểm tra

1. Kernel trick hữu ích ở đâu?
2. Nếu $\gamma$ rất lớn và ranh giới ôm sát từng điểm train, nên nghi ngờ điều gì?
3. Tính $k(a, b)$ RBF với $\gamma = 1$ và $d^2 = 2$.

**Đáp án.** (1) Khi muốn mô hình hóa ranh giới phi tuyến mà không cần tính tường minh mọi tọa độ của không gian biến đổi. (2) Overfitting. (3) $e^{-1 \times 2} = e^{-2} \approx 0{,}135$.

**Nguồn tham khảo:** [Bài 21 về Kernel SVM](https://machinelearningcoban.com/) và [tài liệu SVM của scikit-learn](https://scikit-learn.org/stable/modules/svm.html).
