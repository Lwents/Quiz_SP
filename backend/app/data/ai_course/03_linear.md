# Hồi quy tuyến tính: học một đường thẳng để dự đoán số

**Mục tiêu:** Đọc được mô hình $\hat y = w_0 + w_1x$, tự tính được dự đoán và sai số, và hiểu "huấn luyện" nghĩa là đi tìm đường thẳng có sai số nhỏ nhất.

## Ôn lại kiến thức cần có

Bài này chỉ cần những thứ bạn đã học từ lớp 9 đến lớp 10:

- **Hàm số bậc nhất** $y = ax + b$. Đồ thị là một đường thẳng; $a$ là **hệ số góc** (đi sang phải 1 đơn vị thì $y$ tăng $a$ đơn vị), $b$ là chỗ đường thẳng cắt trục tung. Ví dụ $y = 2x + 1$: khi $x = 3$ thì $y = 7$. Trong bài này ta chỉ đổi tên $a, b$ thành $w_1, w_0$.
- **Trung bình cộng.** Trung bình của $2, 4, 9$ là $(2 + 4 + 9) / 3 = 5$.
- **Bình phương của số âm là số dương.** $(-3)^2 = 9$ và $3^2 = 9$. Bình phương luôn cho kết quả không âm.
- **Ký hiệu tổng** $\sum$. $\sum_{i=1}^{3} a_i$ nghĩa là $a_1 + a_2 + a_3$. Đây chỉ là cách viết gọn của phép cộng nhiều số.

## Bắt đầu từ một câu hỏi

Bạn có bảng chiều cao và cân nặng của vài người bạn. Một người mới cao 165 cm thì nặng khoảng bao nhiêu kg? Bạn không biết chắc, nhưng có thể đoán hợp lý: xem những người cao gần 165 cm trong bảng nặng cỡ nào. Hồi quy tuyến tính làm đúng việc đó, chỉ khác là máy tính tự tìm quy luật và viết nó thành một công thức.

Khi đầu ra là **một con số thay đổi liên tục** (kg, giá nhà, gam CO₂ mỗi km), bài toán gọi là **hồi quy** (regression). Khi đầu ra là một nhóm như "duyệt" hay "từ chối" thì đó là **phân loại**, ta sẽ học ở các bài sau.

## Mô hình là một đường thẳng

Với một đặc trưng đầu vào, mô hình có dạng:

$$\hat y = w_0 + w_1x$$

| Ký hiệu | Ý nghĩa | Trong ví dụ chiều cao – cân nặng |
| --- | --- | --- |
| $x$ | Đặc trưng đầu vào | Chiều cao (cm) |
| $\hat y$ | Giá trị **dự đoán** (đọc là "y mũ") | Cân nặng mô hình đoán (kg) |
| $y$ | Nhãn **thật** | Cân nặng đo được |
| $w_1$ | Hệ số góc: $x$ tăng 1 đơn vị thì $\hat y$ đổi bao nhiêu | Cao thêm 1 cm thì đoán nặng thêm bao nhiêu kg |
| $w_0$ | Hệ số tự do: giá trị của $\hat y$ khi $x = 0$ | Chỉ là chỗ đường thẳng cắt trục dọc |

Ví dụ $w_1 = 0{,}4$ nghĩa là cao thêm 1 cm thì mô hình đoán nặng thêm 0,4 kg. Còn $w_0$ thì đừng cố giải thích ý nghĩa đời thật: không có ai cao 0 cm, nên $w_0$ chỉ giúp đường thẳng nằm đúng chỗ.

## Ví dụ có số: đường nào đoán tốt hơn?

Bốn người có số đo như sau:

| Chiều cao $x$ (cm) | Cân nặng thật $y$ (kg) |
| --- | --- |
| 150 | 54 |
| 160 | 56 |
| 170 | 65 |
| 180 | 68 |

Ta thử hai đường thẳng. **Đường A:** $\hat y = -5 + 0{,}4x$. **Đường B:** $\hat y = 0{,}3x$.

**Sai số** của một mẫu là `dự đoán − số thật`. Với đường A:

| $x$ | $y$ thật | $\hat y$ dự đoán | Sai số $\hat y - y$ | Sai số bình phương |
| --- | --- | --- | --- | --- |
| 150 | 54 | 55 | +1 | 1 |
| 160 | 56 | 59 | +3 | 9 |
| 170 | 65 | 63 | −2 | 4 |
| 180 | 68 | 67 | −1 | 1 |

Tổng các sai số bình phương là 15, trung bình là $15 / 4 = 3{,}75$. Làm tương tự với đường B:

| $x$ | $y$ thật | $\hat y$ dự đoán | Sai số $\hat y - y$ | Sai số bình phương |
| --- | --- | --- | --- | --- |
| 150 | 54 | 45 | −9 | 81 |
| 160 | 56 | 48 | −8 | 64 |
| 170 | 65 | 51 | −14 | 196 |
| 180 | 68 | 54 | −14 | 196 |

Tổng là 537, trung bình là $537 / 4 = 134{,}25$. Số này lớn hơn rất nhiều, nên **đường A tốt hơn đường B**. Máy tính không "nhìn" bằng mắt như ta; nó so sánh hai con số trung bình này.

## Vì sao phải bình phương sai số?

- Nếu cộng thẳng sai số, +3 và −3 triệt tiêu nhau thành 0, trông như "không sai" dù mô hình đoán lệch cả hai phía.
- Bình phương biến mọi sai số thành số không âm nên không còn triệt tiêu.
- Bình phương còn phạt nặng sai số lớn: sai 10 kg bị tính là 100, còn sai 1 kg chỉ bị tính là 1.

Trung bình của các sai số bình phương gọi là **MSE** (Mean Squared Error, sai số bình phương trung bình):

$$\text{MSE} = \frac{1}{N}\sum_{i=1}^{N}(\hat y_i - y_i)^2$$

Trong đó $N$ là số mẫu. **Huấn luyện mô hình hồi quy tuyến tính chính là chọn $w_0, w_1$ sao cho MSE nhỏ nhất.** Cách tìm cụ thể sẽ học ở bài Gradient Descent.

## Sau khi huấn luyện nên làm gì?

1. In ra hệ số và nhớ kèm đơn vị. Hệ số mà không có đơn vị thì rất dễ đọc sai.
2. Dự đoán thử cho một đầu vào mới, rồi kiểm tra đầu vào đó có nằm trong khoảng dữ liệu đã học không (ở trên là 150–180 cm).
3. Đo sai số trên dữ liệu **chưa dùng để học** (tập test), đừng chỉ nhìn sai số trên dữ liệu đã học.

## Hai điều dễ hiểu nhầm

**Ngoại suy.** Mô hình học từ người cao 150–180 cm mà bạn hỏi về người cao 250 cm thì máy vẫn in ra một con số. Nhưng 250 cm nằm ngoài vùng đã học, nên con số đó không đáng tin.

**Hệ số không chứng minh nguyên nhân.** $w_1 = 0{,}4$ chỉ cho biết trong dữ liệu này, người cao hơn thường nặng hơn. Nó không có nghĩa là cao thêm sẽ *làm* tăng cân.

## Tóm tắt

- Hồi quy dự đoán một **con số**; phân loại dự đoán một **nhóm**.
- Mô hình một đặc trưng là đường thẳng $\hat y = w_0 + w_1x$.
- Sai số = dự đoán − số thật. MSE là trung bình các sai số bình phương.
- Huấn luyện là tìm $w_0, w_1$ để MSE nhỏ nhất.
- Khi có nhiều đặc trưng, đường thẳng thành $\hat y = w_0 + w_1x_1 + w_2x_2 + \dots$ Bài CO₂ tiếp theo dùng đúng dạng này với hai đặc trưng Volume và Weight.

## Tự kiểm tra

1. Với $w_0 = -5$, $w_1 = 0{,}4$ và $x = 160$, mô hình dự đoán bao nhiêu kg? Nếu cân nặng thật là 56 kg thì sai số là bao nhiêu?
2. Vì sao không cộng thẳng các sai số để đo chất lượng mô hình?
3. Mô hình học từ người cao 150–180 cm được hỏi về người cao 250 cm. Kết quả này có đáng tin không?

**Đáp án.** (1) $-5 + 0{,}4 \times 160 = 59$ kg; sai số là $59 - 56 = +3$ kg. (2) Sai số dương và âm triệt tiêu nhau, nên tổng có thể bằng 0 dù mô hình sai nhiều. (3) Không đáng tin, vì 250 cm nằm ngoài vùng dữ liệu đã học (ngoại suy).

**Tài liệu học thêm:** [Khóa OLM – phần Hồi quy tuyến tính](https://olm.vn/bg/tri-tue-nhan-tao) và [LinearRegression trong scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LinearRegression.html).
