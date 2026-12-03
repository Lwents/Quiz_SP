# Bài 19: SVM chọn đường biên có lề rộng

**Mục tiêu:** Đọc được đường phân chia, lề và support vectors, đồng thời hiểu vì sao SVM quan tâm các điểm sát ranh giới.

## Ôn lại kiến thức cần có

- **Đường thẳng trong mặt phẳng** (Toán 10): $w_1 x_1 + w_2 x_2 + b = 0$. Các điểm làm biểu thức dương nằm một phía, âm nằm phía kia.
- **Khoảng cách:** khoảng cách giữa hai điểm hoặc từ điểm tới đường thẳng.
- **Độ dài vector:** $\|w\| = \sqrt{w_1^2 + w_2^2}$.
- **Nhãn $\pm 1$:** SVM đặt hai lớp là $-1$ và $+1$ để dấu của điểm số cho biết lớp.
- **Phân loại nhị phân** (Logistic, PLA): tìm ranh giới tách hai lớp.

## Có nhiều đường tách hai nhóm

Vẽ các điểm xanh và đỏ lên mặt phẳng. Có thể có nhiều đường thẳng tách hai màu mà không mắc lỗi trên dữ liệu train. Chọn một đường nằm sát các điểm có thể làm mô hình nhạy với nhiễu. **Support Vector Machine (SVM)** tìm đường biên sao cho **lề** (margin), khoảng cách từ đường tới các điểm gần nhất của mỗi phía, rộng nhất có thể.

Các điểm gần lề nhất gọi là **support vectors**. Chúng "đỡ" vị trí đường biên. Điểm ở rất xa đường thường không quyết định hướng đường khi nghiệm đã ổn định.

## Hình dung lề như con đường giữa hai hàng nhà

Nếu hai dãy nhà nằm hai bên đường, ta muốn đặt con đường ở khoảng trống rộng nhất để xe ít nguy cơ va vào nhà. Lề rộng thường giúp dự đoán bền hơn trước thay đổi nhỏ của vị trí dữ liệu. Nhưng nếu hai lớp chồng lấn, không thể tách sạch bằng đường thẳng; bài kế tiếp cho phép vi phạm lề có kiểm soát.

Với dữ liệu hai chiều, đường là một đường thẳng. Với nhiều đặc trưng, ranh giới trở thành **siêu phẳng**, tên tổng quát cho đường chia trong số chiều cao hơn.

## Ví dụ một chiều: tìm con đường ở giữa

Các điểm lớp $-1$ nằm tại $x = 1$ và $x = 2$; lớp $+1$ tại $x = 4$ và $x = 5$. Ranh giới ở $x = 3$ tách hai nhóm. Điểm số có dấu là $f(x) = x - 3$: nếu $f(x) < 0$ dự đoán lớp $-1$, nếu $f(x) > 0$ dự đoán lớp $+1$.

Điểm $x = 2$ cách ranh giới 1 đơn vị về bên trái; $x = 4$ cách 1 đơn vị về bên phải. Đó là hai điểm sát nhất nên là support vectors. Điểm $x = 1$ và $x = 5$ ở xa hơn và không ép ranh giới dịch chuyển. Chiều rộng lề giữa hai đường biên song song là $1 + 1 = 2$ đơn vị.

SVM chuẩn hóa đường biên để các support vector thỏa $y_i f(x_i) = 1$. Với $w = 1$ và $b = -3$: $x = 2$ có nhãn $-1$ nên $(-1) \times (-1) = 1$; $x = 4$ có nhãn $+1$ nên $(+1) \times (+1) = 1$.

## Ví dụ hai chiều (có chạy máy)

Sáu điểm: lớp $-1$ gồm $(1,1), (2,1), (1,2)$; lớp $+1$ gồm $(3,3), (4,3), (3,4)$. Chạy SVM tuyến tính (scikit-learn, `SVC(kernel="linear")` với $C$ rất lớn) cho kết quả:

$$w = \left(\tfrac{2}{3}, \tfrac{2}{3}\right), \quad b = -3$$

Đường biên là $\tfrac{2}{3}(x_1 + x_2) - 3 = 0$, tức $x_1 + x_2 = 4{,}5$. Ba support vectors là $(2,1)$, $(1,2)$ và $(3,3)$. Kiểm tra bằng tay:

| Điểm | Nhãn $y$ | $f(x) = \tfrac{2}{3}(x_1 + x_2) - 3$ | $y \cdot f(x)$ |
| --- | --- | --- | --- |
| $(2,1)$ | $-1$ | $-1$ | 1 |
| $(1,2)$ | $-1$ | $-1$ | 1 |
| $(3,3)$ | $+1$ | $+1$ | 1 |
| $(1,1)$ | $-1$ | $-5/3$ | $5/3$ |
| $(4,3)$ | $+1$ | $5/3$ | $5/3$ |

Ba support vectors có $y f = 1$ (nằm đúng trên lề), các điểm còn lại có $y f > 1$ (nằm xa lề). Độ dài $\|w\| = \tfrac{2}{3}\sqrt{2} \approx 0{,}943$ nên chiều rộng lề là $2/\|w\| = 3/\sqrt{2} \approx 2{,}12$.

Nếu bỏ điểm $(1,1)$ hoặc $(4,4)$ (không phải support vector) khỏi dữ liệu thì đường biên không đổi; nếu bỏ $(3,3)$ thì đường biên sẽ đổi.

## Hai lưu ý thực hành

1. **Chuẩn hóa đặc trưng:** SVM nhạy với thang đo. Nếu một cột có giá trị hàng nghìn và cột kia từ 0 đến 1, cột lớn chi phối hình học.
2. **Dữ liệu mới:** ranh giới được học từ train; đánh giá trên test độc lập để biết nó có khái quát hay chỉ tách đẹp các điểm đã thấy.

SVM tuyến tính thích hợp khi ranh giới gần tuyến tính và số chiều vừa phải. Nếu cần ranh giới cong, có kernel; nếu lớp chồng lấn, dùng soft margin. Hai bài tiếp theo xử lý hai tình huống đó.

SVM không tự tạo xác suất đáng tin: điểm số quyết định là khoảng cách có dấu đã co giãn, không phải phần trăm chắc chắn.

## Những chỗ dễ nhầm

- **Nhầm lề với đường biên.** Đường biên là $f = 0$; lề là dải giữa $f = -1$ và $f = +1$.
- **Tưởng mọi điểm đều ảnh hưởng.** Chỉ support vectors quyết định đường biên.
- **Quên chuẩn hóa đặc trưng** khi các cột khác thang đo.
- **Đọc điểm số như xác suất.**

## Tóm tắt

- SVM chọn đường biên có lề rộng nhất giữa hai lớp.
- Support vectors là các điểm nằm trên lề, quyết định đường biên.
- Lề rộng $= 2/\|w\|$ khi chuẩn hóa $y f = 1$ cho support vector.
- Cần chuẩn hóa đặc trưng và đánh giá trên test.

## Tự kiểm tra

1. Những điểm nào quyết định vị trí biên nhiều nhất?
2. Trong ví dụ một chiều, nếu thêm một điểm lớp $+1$ tại $x = 8$, đường biên có đổi không?
3. Với $w = (1, 0)$, chiều rộng lề là bao nhiêu?

**Đáp án.** (1) Các điểm gần lề nhất, tức support vectors. (2) Không; điểm $x = 8$ ở xa, không phải support vector. (3) $2/\|w\| = 2/1 = 2$.

**Nguồn tham khảo:** [Bài 19 về Support Vector Machine](https://machinelearningcoban.com/) và [tài liệu SVM của scikit-learn](https://scikit-learn.org/stable/modules/svm.html).
