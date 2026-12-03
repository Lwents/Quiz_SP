# Bài CO₂: hồi quy tuyến tính nhiều biến

**Mục tiêu:** Đọc đúng thứ tự cột của `X`, hiểu ý nghĩa từng hệ số và thực hiện bài dự đoán CO₂ thầy giao.

## Ôn lại kiến thức cần có

- **Hồi quy tuyến tính một biến** (bài trước): $\hat y = w_0 + w_1x$, dự đoán một con số từ một đặc trưng.
- **Đơn vị đo.** Dung tích động cơ (Volume) đo bằng cm³, khối lượng xe (Weight) đo bằng kg, lượng khí thải CO₂ đo bằng g/km. Mỗi hệ số mang đơn vị của "đầu ra chia cho đầu vào".
- **Thứ tự quan trọng.** Hai cặp số $(1600, 1100)$ và $(1100, 1600)$ là hai điểm khác nhau. Khi ghép số vào công thức, mỗi số phải đứng đúng vị trí.
- **Số hàng và số cột của `X`** (bài đầu tiên): số hàng là số xe, số cột là số đặc trưng.

## Từ một đầu vào sang hai đầu vào

Một chiếc xe có **dung tích động cơ** và **khối lượng**. Mô hình hai đặc trưng là:

$$\widehat{CO_2} = w_0 + w_1 \times \text{Volume} + w_2 \times \text{Weight}$$

Nếu có 10 xe thì `X` là bảng $10 \times 2$ và `y` gồm 10 số CO₂. Một xe mới phải được nhập thành **một hàng có đúng hai số, theo đúng thứ tự cột đã học**.

> **Cẩn thận thứ tự cột:** Ví dụ W3Schools tạo `X` theo `[Weight, Volume]`; notebook thực hành trong Downloads tạo `X1` theo `[Volume, Weight]`. Cùng cặp số `2300, 1300` sẽ có ý nghĩa khác nhau nếu đổi thứ tự. Hãy nhìn dòng tạo `X` trước khi gọi `predict`.

### Một ví dụ số để thấy vì sao thứ tự quan trọng

Giả sử (các hệ số này tự đặt cho dễ tính, không phải kết quả thật) mô hình đã học được $w_0 = 50$, $w_1 = 0{,}02$ và $w_2 = 0{,}03$ theo thứ tự cột `[Volume, Weight]`.

- Xe có Volume 1600 và Weight 1100, nhập đúng thứ tự `[1600, 1100]`: $50 + 0{,}02 \times 1600 + 0{,}03 \times 1100 = 50 + 32 + 33 = 115$.
- Nếu nhập nhầm thành `[1100, 1600]`: $50 + 0{,}02 \times 1100 + 0{,}03 \times 1600 = 50 + 22 + 48 = 120$.

Chương trình vẫn chạy bình thường nhưng cho ra kết quả khác. Lỗi này không báo, nên bạn phải tự kiểm tra thứ tự cột.

## Làm bài theo từng bước

1. Đọc ba cột dữ liệu: `Volume`, `Weight`, `CO2`. **Không** đưa cột `CO2` vào `X`, vì đó là đáp án cần dự đoán.
2. Tạo `X` từ **hai** cột đầu vào, và `y` từ cột CO₂.
3. Huấn luyện mô hình và in `intercept_` ($w_0$) cùng `coef_` ($w_1, w_2$).
4. Dự đoán xe mới theo đúng thứ tự cột ở bước 2.
5. Ghi rõ đơn vị: `Volume` thường là cm³, `Weight` là kg, CO₂ có thể là g/km theo bảng ví dụ.

```python
from sklearn.linear_model import LinearRegression

# Ví dụ nhỏ tự tạo; cột 0 là Volume, cột 1 là Weight.
X = [[1000, 790], [1200, 1160], [1500, 1140], [1600, 1150]]
y = [99, 95, 105, 99]
model = LinearRegression().fit(X, y)
print(model.intercept_, model.coef_)
print(model.predict([[2300, 1300]]))
```

Bốn dòng minh họa quá ít để kết luận khoa học; chúng chỉ giúp bạn thấy đầu vào và đầu ra của lệnh. Để làm bài thầy giao, dùng bảng đầy đủ trong notebook và báo rõ nguồn dữ liệu.

## Hệ số nói gì?

- Khi `Volume` tăng 1 cm³ còn `Weight` giữ nguyên, dự đoán đổi $w_1$ đơn vị CO₂.
- Khi `Weight` tăng 1 kg còn `Volume` giữ nguyên, dự đoán đổi $w_2$ đơn vị CO₂.

Chữ "giữ nguyên" rất quan trọng: mỗi hệ số mô tả tác động của **một** đặc trưng khi các đặc trưng còn lại không đổi. Vì đơn vị đo khác nhau (cm³ và kg), **không được so độ lớn $w_1$ với $w_2$** như thể chúng cùng đơn vị rồi kết luận đặc trưng nào "quan trọng hơn".

## Những chỗ dễ nhầm

- **Đưa cột nhãn vào `X`.** Mô hình sẽ "biết" đáp án ngay từ đầu vào.
- **Đảo thứ tự cột khi dự đoán** so với lúc huấn luyện (xem ví dụ 115 và 120 ở trên).
- **So sánh hệ số khác đơn vị** để kết luận cái nào quan trọng hơn.
- **Quên đơn vị** khi báo cáo kết quả.

## Tóm tắt

- Hồi quy nhiều biến: $\hat y = w_0 + w_1x_1 + w_2x_2$.
- `X` có số hàng bằng số xe và số cột bằng số đặc trưng; xe mới là một hàng có đủ các cột, đúng thứ tự.
- Mỗi hệ số nói lên tác động của một đặc trưng khi các đặc trưng khác giữ nguyên.

## Tự kiểm tra

1. Với $w_0 = 50$, $w_1 = 0{,}02$, $w_2 = 0{,}03$ (theo thứ tự `[Volume, Weight]`), dự đoán CO₂ cho xe Volume 1300 và Weight 1000.
2. Vì sao không nên đưa cột `CO2` vào `X`?
3. Hệ số $w_1 = 0{,}02$ có nghĩa là gì?

**Đáp án.** (1) $50 + 0{,}02 \times 1300 + 0{,}03 \times 1000 = 50 + 26 + 30 = 106$. (2) Vì `CO2` chính là đáp án cần dự đoán; đưa vào `X` là cho mô hình nhìn trước đáp án. (3) Khi Volume tăng 1 cm³ và Weight giữ nguyên thì dự đoán CO₂ tăng 0,02 g/km.

**Bài tự làm:** Trả lời bốn câu thầy gửi ngày 11/09: `X` có mấy chiều, nhãn `y` biểu diễn gì, hàm tuyến tính học được gồm các hệ số nào, và dự đoán vài xe mới ra sao. [Trang ví dụ W3Schools thầy chia sẻ](https://www.w3schools.com/python/python_ml_multiple_regression.asp).
