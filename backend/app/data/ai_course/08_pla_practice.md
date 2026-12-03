# Thực hành tuần 3: 20 khách train, 10 khách test

**Mục tiêu:** Làm đúng yêu cầu PLA của thầy, dự đoán khách mới `(15,630)` và so sánh với `sklearn` một cách công bằng.

## Ôn lại kiến thức cần có

- **PLA** (bài trước): học trọng số $w$ để đường thẳng chia hai nhóm; nhãn $+1$ (duyệt) và $-1$ (từ chối); cập nhật khi $y_i \times \text{score} \le 0$.
- **Tách train và test** (bài *Học và kiểm tra*): train để học, test để chấm cuối, không được nhìn nhãn test trong lúc huấn luyện.
- **Chuẩn hóa bằng phép chia 100:** điểm tín dụng $630$ trở thành $6{,}3$. Mọi tập dữ liệu và khách mới đều đổi theo cùng một quy tắc.
- **Phần trăm đúng** (accuracy): số mẫu đoán đúng chia cho tổng số mẫu. Ví dụ đoán đúng 17 trên 20 mẫu là $17/20 = 85\%$.
- **Kích thước mảng** `n × m`: `n` hàng (mẫu), `m` cột (đặc trưng).

## Đọc đúng yêu cầu

Tin của Phạm Thọ Hoàn ngày 25/09 yêu cầu:

1. Huấn luyện PLA trên **20 khách đã gán nhãn**.
2. Đánh giá trên **10 khách độc lập**.
3. Dự đoán khách `(thu nhập = 15, điểm tín dụng = 630)`.
4. Tính `accuracy_train` và `accuracy_test`.
5. Cuối cùng so với `sklearn.Perceptron`.

Tùng báo đã tạo chỗ nộp bài tuần 3 trên CST.

## Các bước thực hiện

1. Kiểm tra kích thước: `X_train: 20 × 2`, `y_train: 20`, `X_test: 10 × 2`, `y_test: 10`.
2. Dùng **cùng phép đổi** `điểm tín dụng / 100` cho train, test và khách `(15,630)`.
3. Thêm cột 1 nếu tự cài đặt PLA để học $w_0$.
4. Lặp qua từng mẫu train, cập nhật khi `y_i × score ≤ 0`, nhưng có giới hạn số epoch.
5. In $w_0, w_1, w_2$, dự đoán của khách mới và hai độ chính xác. Ghi rõ nhãn `+1 = duyệt`, `-1 = từ chối`.
6. Huấn luyện `sklearn.Perceptron` **trên đúng tập train đã đổi thang**; dự đoán trên đúng tập test. So sánh kết quả, không ép hai vector trọng số phải giống hệt nhau vì thứ tự cập nhật và điều kiện dừng có thể khác.

```python
import numpy as np
from sklearn.linear_model import Perceptron
from sklearn.metrics import accuracy_score

# X_train, y_train, X_test, y_test lấy từ bảng bài tập.
X_train_scaled = X_train.copy().astype(float)
X_test_scaled = X_test.copy().astype(float)
X_train_scaled[:, 1] /= 100
X_test_scaled[:, 1] /= 100

model = Perceptron(max_iter=2000, tol=None, shuffle=False, random_state=42)
model.fit(X_train_scaled, y_train)
print('Train:', accuracy_score(y_train, model.predict(X_train_scaled)))
print('Test:', accuracy_score(y_test, model.predict(X_test_scaled)))
print('Khách mới:', model.predict([[15, 6.3]])[0])
```

Đoạn mã này cần bốn mảng dữ liệu của bài tập; nó không tự tạo kết quả khi chưa có dữ liệu. Đừng chép một tỷ lệ accuracy hoặc quyết định cho vay từ người khác rồi gắn vào bài mình: kết quả phụ thuộc đúng bảng, cách đổi thang và thuật toán đang chạy.

### Đọc từng dòng của đoạn mã

| Dòng | Làm gì |
| --- | --- |
| `X_train.copy().astype(float)` | Sao chép và đổi sang số thực để chia được, không làm hỏng dữ liệu gốc |
| `X_train_scaled[:, 1] /= 100` | Chia cột thứ hai (điểm tín dụng) cho 100 |
| `Perceptron(max_iter=2000, tol=None, ...)` | Giới hạn 2000 epoch, không dừng sớm theo ngưỡng sai số |
| `shuffle=False` | Giữ nguyên thứ tự mẫu để kết quả lặp lại được |
| `model.predict([[15, 6.3]])` | Khách mới đã đổi thang: 630 thành 6,3 |

## Những lỗi hay gặp

- **Quên đổi thang cho khách mới.** Đưa `[15, 630]` thay vì `[15, 6.3]` cho mô hình đã học trên điểm chia 100.
- **Chỉ đổi thang cho tập train.** Tập test cũng phải đổi bằng đúng quy tắc đó.
- **Chép kết quả của bạn khác.** Mỗi người có thể có bảng, thang và cách cài đặt khác nhau.
- **Không giới hạn số epoch** khi tự cài PLA.
- **Báo accuracy mà không nói rõ là train hay test.**

## Nộp bài có thể kiểm tra được

Bài nộp nên ghi đủ: **dữ liệu**, **quy ước nhãn**, **phương pháp chuẩn hóa**, **trọng số**, **dự đoán**, **train accuracy** và **test accuracy**. Nếu hai cách (tự cài đặt và `sklearn`) cho kết quả khác nhau, kèm vài dòng giải thích về điều kiện dừng, thứ tự mẫu và cách cài đặt.

## Tóm tắt

- Train PLA trên 20 khách, đánh giá trên 10 khách độc lập, dự đoán khách `(15, 630)`.
- Mọi dữ liệu và khách mới phải dùng cùng phép chia 100.
- So sánh `sklearn.Perceptron` công bằng: cùng tập train đã đổi thang, cùng tập test.
- Báo cáo đủ train accuracy, test accuracy và quy ước nhãn.

## Tự kiểm tra

1. Khách mới có điểm tín dụng 630. Giá trị nào được đưa vào mô hình và vì sao?
2. Mô hình đoán đúng 20 trên 20 khách train nhưng chỉ 6 trên 10 khách test. Điều đó gợi ý gì?
3. Vì sao không nên mong hai vector trọng số (tự cài đặt và `sklearn`) giống hệt nhau?

**Đáp án.** (1) Đưa vào $6{,}3$, vì mô hình đã học trên điểm tín dụng chia 100; mọi dữ liệu mới phải qua đúng phép đổi đó. (2) Accuracy train là 100% nhưng accuracy test chỉ 60%: mô hình nhớ tập train mà chưa tổng quát tốt cho khách mới (dấu hiệu quá khớp, học thuộc). (3) Vì thứ tự cập nhật, điều kiện dừng và cách cài đặt có thể khác, nên có nhiều đường thẳng cùng chia đúng tập train.
