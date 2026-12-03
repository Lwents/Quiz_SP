# MLP: học ranh giới phi tuyến bằng nhiều lớp

**Mục tiêu:** Mô tả được luồng tính toán trong một MLP, liên hệ backpropagation với Gradient Descent và nhận ra rủi ro học thuộc.

## Ôn lại kiến thức cần có

- **Hàm hợp** (Toán 11): $f(g(x))$ nghĩa là tính $g(x)$ trước rồi đưa kết quả vào $f$. Một mạng nhiều lớp chính là nhiều hàm lồng nhau.
- **Quy tắc đạo hàm của hàm hợp** (quy tắc chuỗi, Toán 11–12): đạo hàm của $f(g(x))$ là $f'(g(x)) \cdot g'(x)$. Muốn biết đầu vào ảnh hưởng đầu ra thế nào qua nhiều bước, ta nhân các "độ dốc" từng bước.
- **Hàm ReLU:** $\text{ReLU}(x) = \max(0, x)$, tức giữ số dương và đổi số âm thành 0. Đạo hàm của nó là 1 khi $x > 0$ và 0 khi $x < 0$.
- **Gradient Descent** (bài trước): $w \leftarrow w - \eta \cdot \text{gradient}$.
- **Tuyến tính và phi tuyến.** Hàm tuyến tính có dạng $a x + b$ (đồ thị là đường thẳng). Hàm phi tuyến không phải đường thẳng, ví dụ ReLU, bình phương, sigmoid.

## Vì sao cần nhiều hơn một đường thẳng?

Perceptron chia hai nhóm bằng một đường thẳng (hoặc một mặt phẳng trong nhiều chiều). Nếu nhóm A nằm ở giữa còn nhóm B bao quanh thành vòng, một đường thẳng không thể tách hai nhóm đúng hết. Thêm dữ liệu cũng không sửa được giới hạn hình dạng của mô hình.

Ví dụ kinh điển là phép **XOR**: đầu ra là 1 khi hai đầu vào **khác nhau**.

| $x_1$ | $x_2$ | XOR |
| --- | --- | --- |
| 0 | 0 | 0 |
| 0 | 1 | 1 |
| 1 | 0 | 1 |
| 1 | 1 | 0 |

Bốn điểm $(0,0)$ và $(1,1)$ có nhãn 0, còn $(0,1)$ và $(1,0)$ có nhãn 1. Hai điểm nhãn 0 nằm chéo nhau, hai điểm nhãn 1 cũng chéo nhau, nên **không có đường thẳng nào tách được** chúng.

**Multi-Layer Perceptron (MLP)** là mạng nơ-ron truyền thẳng có lớp đầu vào, một hoặc nhiều lớp ẩn và lớp đầu ra. Mỗi nơ-ron lấy đầu vào, nhân với trọng số, cộng hệ số lệch rồi áp dụng một **hàm kích hoạt**:

```text
đầu vào → tổng có trọng số → hàm kích hoạt → đầu ra của nơ-ron
```

## Các lớp làm nhiệm vụ gì?

1. **Lớp đầu vào:** nhận các đặc trưng. Ví dụ hai số là chiều dài và chiều rộng cánh hoa.
2. **Lớp ẩn:** kết hợp thông tin để tạo các biểu diễn trung gian. Nhiều nơ-ron có thể phát hiện những kiểu kết hợp khác nhau.
3. **Lớp đầu ra:** tạo dự đoán. Bài hồi quy có thể có một số đầu ra; phân loại nhiều lớp có một điểm hoặc xác suất cho mỗi lớp.

Nếu tất cả các lớp chỉ thực hiện biến đổi tuyến tính, nối nhiều lớp vẫn tương đương **một** phép tuyến tính lớn. **Hàm kích hoạt phi tuyến** như ReLU cho phép mạng tạo ranh giới cong hoặc nhiều vùng quyết định.

## Một mạng nhỏ giải được XOR

Mạng có 2 đầu vào, 2 nơ-ron ẩn dùng ReLU và 1 đầu ra:

- $h_1 = \text{ReLU}(x_1 + x_2)$
- $h_2 = \text{ReLU}(x_1 + x_2 - 1)$
- đầu ra $= h_1 - 2 h_2$

| $(x_1, x_2)$ | $h_1$ | $h_2$ | Đầu ra $h_1 - 2h_2$ | XOR đúng |
| --- | --- | --- | --- | --- |
| $(0, 0)$ | 0 | 0 | 0 | 0 |
| $(0, 1)$ | 1 | 0 | 1 | 1 |
| $(1, 0)$ | 1 | 0 | 1 | 1 |
| $(1, 1)$ | 2 | 1 | $2 - 2 = 0$ | 0 |

Đầu ra khớp cả bốn dòng. Chính ReLU ở lớp ẩn (đưa $x_1 + x_2 - 1$ về 0 khi nó âm) làm mạng "bẻ cong" được ranh giới. Nếu bỏ ReLU thì đầu ra thành $(x_1 + x_2) - 2(x_1 + x_2 - 1) = 2 - (x_1 + x_2)$, một hàm tuyến tính và không thể giải được XOR.

## Mạng học bằng vòng lặp nào?

1. **Lan truyền xuôi:** đưa một mẫu qua các lớp để tính dự đoán.
2. **Đo lỗi:** so sánh dự đoán với nhãn thật bằng hàm mất mát.
3. **Lan truyền ngược (backpropagation):** tính xem mỗi trọng số góp phần vào lỗi nhiều đến mức nào, dùng quy tắc chuỗi từ lớp cuối ngược về lớp đầu.
4. **Gradient Descent:** cập nhật trọng số để giảm lỗi, với tốc độ học (*learning rate*) đã chọn.
5. **Lặp lại:** xử lý nhiều mẫu qua nhiều vòng, rồi kiểm tra trên dữ liệu chưa dùng khi huấn luyện.

Backpropagation tính **gradient**; Gradient Descent dùng gradient đó để **đổi trọng số**. Hai khái niệm liên quan nhưng không phải cùng một bước. Điều này nối trực tiếp với bài Gradient Descent đã học: điểm mới là đạo hàm được truyền qua nhiều lớp.

### Ví dụ lan truyền ngược với một nơ-ron

Một nơ-ron có $z = w x + b$, đầu ra $a = \text{ReLU}(z)$ và mất mát $L = (a - y)^2$. Cho $x = 2$, $w = 0{,}5$, $b = 0$, nhãn thật $y = 3$.

- Lan truyền xuôi: $z = 0{,}5 \times 2 = 1$, $a = 1$, $L = (1 - 3)^2 = 4$.
- Quy tắc chuỗi: $\dfrac{\partial L}{\partial w} = \dfrac{\partial L}{\partial a} \cdot \dfrac{\partial a}{\partial z} \cdot \dfrac{\partial z}{\partial w} = 2(a - y) \cdot 1 \cdot x = 2(-2) \cdot 1 \cdot 2 = -8$.
- Gradient Descent với $\eta = 0{,}1$: $w = 0{,}5 - 0{,}1 \times (-8) = 1{,}3$.
- Kiểm tra: $z = 1{,}3 \times 2 = 2{,}6$, $a = 2{,}6$, $L = (2{,}6 - 3)^2 = 0{,}16$. Mất mát giảm từ 4 xuống 0,16.

Trong mạng lớn, máy tính làm đúng phép nhân chuỗi này cho từng trọng số ở từng lớp.

## Ví dụ nhìn thấy ranh giới cong

Hãy tưởng tượng trên mặt phẳng, nhóm xanh nằm gần tâm còn nhóm đỏ nằm thành vòng bao quanh. Một đường thẳng duy nhất không thể bao lấy nhóm xanh. MLP có thể dùng lớp ẩn tạo các đặc trưng trung gian gần với "điểm này có nằm gần tâm không?", sau đó lớp đầu ra kết hợp chúng để chia hai nhóm. MLP **học** trọng số từ ví dụ; người viết chương trình không cần tự vẽ trước đường cong chính xác.

## Một ví dụ sử dụng scikit-learn

Đoạn mã dưới đây tạo dữ liệu minh họa hai nhóm cong, chia riêng tập test và chuẩn hóa đặc trưng trước khi huấn luyện:

```python
from sklearn.datasets import make_moons
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = make_moons(n_samples=300, noise=0.20, random_state=7)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.25, random_state=7, stratify=y
)

model = make_pipeline(
    StandardScaler(),
    MLPClassifier(hidden_layer_sizes=(16, 8), max_iter=1000, random_state=7)
)
model.fit(X_train, y_train)
print("Accuracy trên test:", model.score(X_test, y_test))
```

`(16, 8)` nghĩa là có hai lớp ẩn, lần lượt 16 và 8 nơ-ron; đây là lựa chọn minh họa, không phải cấu hình tốt cho mọi bài. `StandardScaler` giúp các đặc trưng nằm trên thang đo dễ tối ưu hơn. `stratify=y` giữ tỷ lệ hai nhãn gần giống nhau khi chia train và test. Accuracy chỉ là một chỉ số; nếu các lớp mất cân bằng, cần xem thêm precision, recall và ma trận nhầm lẫn.

## Đổi lại, mô hình có thể phức tạp hơn mức cần thiết

- Mạng nhiều trọng số có thể **học thuộc** tập train, nhưng dự đoán kém cho dữ liệu mới.
- Huấn luyện phụ thuộc vào tốc độ học, số lớp, số nơ-ron, khởi tạo và cách chia dữ liệu.
- Dữ liệu đầu vào khác thang đo thường cần chuẩn hóa; phép chuẩn hóa phải được học từ tập train rồi áp dụng cho test.
- MLP khó giải thích hơn một phương trình hồi quy đơn giản.

Vì vậy, hãy thử mô hình đơn giản làm mốc, xem khoảng cách giữa điểm train và test, và chỉ tăng độ phức tạp khi có lý do. Mô hình mạnh hơn không tự động đồng nghĩa với kết quả đáng tin hơn.

## Những chỗ dễ nhầm

- **Quên hàm kích hoạt phi tuyến.** Khi đó nhiều lớp chỉ tương đương một lớp.
- **Nhầm backpropagation với Gradient Descent.** Một cái tính gradient, một cái dùng gradient để cập nhật.
- **Tin điểm train cao là mô hình tốt.** Phải xem điểm test.
- **Quên chuẩn hóa dữ liệu** hoặc chuẩn hóa trên cả tập test.

## Tóm tắt

- MLP gồm lớp đầu vào, các lớp ẩn và lớp đầu ra; hàm kích hoạt phi tuyến cho phép học ranh giới cong (ví dụ XOR).
- Mạng học bằng vòng lặp: xuôi, đo lỗi, lan truyền ngược, cập nhật.
- Backpropagation tính gradient bằng quy tắc chuỗi; Gradient Descent dùng gradient để đổi trọng số.
- Mạng mạnh dễ học thuộc, nên luôn kiểm tra trên dữ liệu chưa thấy.

## Tự kiểm tra

1. Nơ-ron lấy tổng có trọng số rồi áp dụng điều gì để mạng học được quan hệ phi tuyến?
2. Backpropagation làm gì và Gradient Descent làm gì?
3. Với mạng XOR ở trên, tính đầu ra cho $(x_1, x_2) = (1, 1)$.

**Đáp án.** (1) Hàm kích hoạt phi tuyến (ví dụ ReLU). (2) Backpropagation tính gradient, tức đóng góp của từng trọng số vào lỗi. Gradient Descent dùng gradient đó để cập nhật trọng số. (3) $h_1 = \text{ReLU}(2) = 2$, $h_2 = \text{ReLU}(1) = 1$, đầu ra $= 2 - 2 \times 1 = 0$, đúng với XOR của $(1, 1)$.

**Nguồn:** [Mạng nơ-ron nhiều lớp trong tài liệu scikit-learn](https://scikit-learn.org/stable/modules/neural_networks_supervised.html) và [lộ trình AI trên OLM](https://olm.vn/bg/tri-tue-nhan-tao).
