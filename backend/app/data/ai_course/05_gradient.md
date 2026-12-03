# Gradient Descent: sửa mô hình từng bước nhỏ

**Mục tiêu:** Hiểu vì sao mô hình phải cập nhật hệ số, vai trò của learning rate và cách nhận ra mô hình không hội tụ.

## Ôn lại kiến thức cần có

- **Đạo hàm cho biết độ dốc.** Ở lớp 11–12, đạo hàm của hàm số tại một điểm cho biết hàm đang tăng hay giảm và nhanh cỡ nào. Ví dụ hàm $f(w) = (w - 3)^2$ có đạo hàm $2(w - 3)$: tại $w = 5$ đạo hàm bằng 4 (dương nên hàm đang tăng), tại $w = 1$ đạo hàm bằng $-4$ (âm nên hàm đang giảm).
- **Điểm thấp nhất của một hàm** tìm được bằng cách đi ngược chiều tăng. Nếu đạo hàm dương thì đi sang trái, nếu âm thì đi sang phải.
- **Vector** là một dãy số, ví dụ $w = [w_0, w_1]$. Phép cộng, trừ và nhân với một số được làm từng phần tử.
- **Sai số bình phương trung bình** (bài *Hồi quy tuyến tính*): trung bình các $(\hat y - y)^2$ trên mọi mẫu. Mô hình tốt khi con số này nhỏ.

## Hình dung đường xuống dốc

Bạn đứng trên một sườn đồi trong sương mù, chỉ biết ở chỗ mình đứng hướng nào dốc xuống. Bạn bước một đoạn theo hướng xuống, đo lại, rồi bước tiếp. **Gradient Descent** (hạ gradient) làm đúng như vậy trên "ngọn đồi sai số": nó đổi các hệ số $w$ từng chút một để sai số giảm dần.

Với hồi quy tuyến tính, dự đoán cho mọi hàng là `X @ w`. Một cách đo sai số là trung bình bình phương sai lệch. **Vector `gradient`** chỉ hướng mà sai số **tăng** nhanh nhất; muốn giảm sai số, ta đi **ngược** hướng đó:

$$w_{\text{new}} = w_{\text{old}} - \eta \cdot \text{gradient}$$

Trong đó $\eta$ (đọc là "eta") là **learning rate** (tốc độ học), tức độ dài mỗi bước. `epoch` là một lượt đi qua toàn bộ tập dữ liệu khi cập nhật theo cả tập.

- Learning rate quá lớn: bước quá dài, nhảy qua điểm tốt và dao động hoặc phát nổ.
- Learning rate quá nhỏ: học rất chậm.

## Một vòng lặp minh họa

```python
import numpy as np

def gradient_descent(X, y, lr=0.1, epochs=1000):
    w = np.zeros(X.shape[1])
    for _ in range(epochs):
        error = X @ w - y
        gradient = X.T @ error / len(y)
        w -= lr * gradient
    return w
```

Trong đoạn mã này, `X` đã có một **cột toàn số 1** ở đầu để học $w_0$ (hệ số tự do, còn gọi là bias). Nếu quên cột 1, mô hình bị ép đi qua gốc tọa độ. Công thức gradient ở trên ứng với hàm mất mát $\frac{1}{2N}\sum (\hat y - y)^2$.

## Tính tay hai bước đầu

Dữ liệu: 3 điểm $(x, y) = (1, 2), (2, 3), (3, 4)$. Đường thẳng đúng là $y = 1 + x$, tức $w = [1, 1]$. Cột đầu của `X` là 1 (cho $w_0$), cột sau là $x$. Chọn $w$ ban đầu bằng $[0, 0]$ và $\eta = 0{,}1$.

**Bước 1.** Dự đoán toàn 0, nên sai số $\hat y - y = [-2, -3, -4]$.

- Gradient của $w_0$: $(-2 - 3 - 4)/3 = -3$.
- Gradient của $w_1$: $(1 \cdot (-2) + 2 \cdot (-3) + 3 \cdot (-4))/3 = -20/3 \approx -6{,}67$.
- Cập nhật: $w_0 = 0 - 0{,}1 \times (-3) = 0{,}3$ và $w_1 = 0 - 0{,}1 \times (-6{,}67) \approx 0{,}67$.

**Bước 2.** Với $w = [0{,}3;\ 0{,}67]$, dự đoán là $[0{,}97;\ 1{,}63;\ 2{,}30]$, sai số $[-1{,}03;\ -1{,}37;\ -1{,}70]$. Gradient $\approx [-1{,}37;\ -2{,}96]$, nên $w \approx [0{,}44;\ 0{,}96]$.

| Vòng | $w_0$ | $w_1$ | Sai số trung bình (mất mát) |
| --- | --- | --- | --- |
| Đầu | 0 | 0 | 4,83 |
| 1 | 0,30 | 0,67 | 0,97 |
| 2 | 0,44 | 0,96 | 0,20 |

Sau mỗi vòng, $w$ tiến gần hơn tới $[1, 1]$ và sai số giảm rõ rệt. Chạy đủ 1000 vòng với $\eta = 0{,}1$ thì $w$ hội tụ về đúng $[1, 1]$.

### Learning rate quá lớn thì sao?

Cùng bài toán trên nhưng đổi $\eta = 0{,}9$: sai số qua các vòng là 4,83, rồi 76,8, rồi 1223, rồi 19 492… **tăng vọt thay vì giảm**. Mô hình **phát nổ** vì bước đi quá dài, nhảy từ bên này sang bên kia thung lũng và mỗi lần càng cao hơn.

## Vì sao cần đổi thang đo?

Trong bài xe, `Volume` cỡ 1000–2000 còn CO₂ cỡ 90–110. Trong bài khách hàng, thu nhập cỡ 5–40 còn điểm tín dụng cỡ 500–800. Các cột lệch thang đo khiến một learning rate dùng chung dễ cập nhật thiếu cân đối: cột có số lớn làm gradient quá lớn, cột có số nhỏ thì hầu như không nhúc nhích.

Cách xử lý là **chuẩn hóa** mỗi cột bằng trung bình và độ lệch chuẩn của tập train, hoặc dùng một quy tắc minh họa như chia điểm tín dụng cho 100. Cần áp dụng đúng phép đổi này cho dữ liệu mới.

## Những chỗ dễ nhầm

- **Gradient chỉ hướng tăng, không phải hướng giảm.** Phải trừ đi, không phải cộng.
- **Quên cột số 1** nên mất hệ số tự do $w_0$.
- **Chỉ tăng số epoch khi sai số không giảm.** Nguyên nhân thường là learning rate hoặc thang đo, tăng epoch không giúp.
- **Dùng learning rate quá lớn** làm sai số tăng thay vì giảm.

## Tóm tắt

- Gradient Descent sửa $w$ từng bước nhỏ theo hướng làm sai số giảm: $w \leftarrow w - \eta \cdot \text{gradient}$.
- Learning rate quá lớn thì phát nổ, quá nhỏ thì chậm.
- Cần cột số 1 cho hệ số tự do, và cần chuẩn hóa thang đo các cột.
- Theo dõi sai số theo từng epoch để biết mô hình đang giảm, dao động hay phát nổ.

## Tự kiểm tra

1. Gradient của một hệ số đang là số dương. Hệ số đó sẽ tăng hay giảm sau một bước cập nhật?
2. Sai số tăng sau nhiều vòng. Bạn nên kiểm tra những gì trước khi tăng số epoch?
3. Với $w = [0, 0]$, $\eta = 0{,}1$ và gradient $= [-3, -6{,}67]$, tính $w$ mới.

**Đáp án.** (1) Giảm, vì $w_{\text{new}} = w_{\text{old}} - \eta \cdot \text{gradient}$ và gradient dương nên ta trừ đi một số dương. (2) Kiểm tra thứ tự cột, dấu trừ trong công thức cập nhật, thang đo đầu vào và learning rate; in vài giá trị sai số theo epoch để biết mô hình đang giảm, dao động hay phát nổ. (3) $w = [0 - 0{,}1 \times (-3);\ 0 - 0{,}1 \times (-6{,}67)] = [0{,}3;\ 0{,}667]$.

**Nguồn học thêm:** [Lộ trình Gradient Descent trên OLM](https://olm.vn/bg/tri-tue-nhan-tao). Tùng thông báo có bài nộp Gradient Descent tuần 2 trên CST.
