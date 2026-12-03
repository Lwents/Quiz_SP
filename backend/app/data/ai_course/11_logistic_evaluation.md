# Thực hành Logistic Regression với 8 đặc trưng

**Mục tiêu:** Đọc đúng bài dự đoán vỡ nợ nhiều biến và đánh giá mô hình bằng tập test, accuracy và ma trận nhầm lẫn.

## Ôn lại kiến thức cần có

- **Logistic Regression** (hai bài trước): $z = w_0 + w_1x_1 + \dots$ rồi $p = \text{sigmoid}(z)$; ở bài này $y = 1$ là không vỡ nợ và $y = 0$ là vỡ nợ.
- **Tách train và test:** chỉ `fit` trên train, đánh giá trên test chưa từng thấy.
- **Accuracy** là số đoán đúng chia cho tổng số mẫu. Nó có thể gây hiểu nhầm khi một nhóm quá ít (bài *Học và kiểm tra*).
- **Phân số và phần trăm:** $17/20 = 85\%$.
- **Bảng hai chiều** có hàng và cột; ô ở hàng $i$, cột $j$ đếm số mẫu thuộc cả hai điều kiện.

## Tám cột đầu vào thầy nêu

| Vị trí | Đặc trưng | Hiểu đơn giản |
| --- | --- | --- |
| 0 | `Income` | Thu nhập |
| 1 | `Age` | Tuổi |
| 2 | `Loan_Amount` | Số tiền vay |
| 3 | `Credit_Score` | Điểm tín dụng |
| 4 | `Years_Employed` | Số năm làm việc |
| 5 | `Debt_To_Income` | Tỷ lệ nợ so với thu nhập |
| 6 | `Num_Credit_Cards` | Số thẻ tín dụng |
| 7 | `Prior_Defaults` | Số lần vỡ nợ trước đây |

Theo tin nhắn trong nhóm, **`y = 1` là không vỡ nợ; `y = 0` là vỡ nợ**. `X_train` phải có 8 cột và `X_test` cũng phải có đúng 8 cột theo **cùng thứ tự**. Nếu đổi chỗ tuổi và thu nhập, chương trình có thể vẫn chạy nhưng kết quả sai ý nghĩa.

## Bài tập theo thứ tự

1. Viết dạng mô hình: $z = w_0 + w_1 \cdot \text{Income} + \dots + w_8 \cdot \text{Prior\_Defaults}$, rồi $P(y = 1 \mid X) = \text{sigmoid}(z)$ theo quy ước trên.
2. Chỉ dùng `X_train, y_train` để `fit`. Nếu chuẩn hóa, học phép chuẩn hóa trên train rồi biến đổi test bằng đúng bộ đã học.
3. In `intercept_`, `coef_`, `classes_` và giải thích vì sao có 1 bias và 8 trọng số.
4. Dự đoán `X_test`, so với `y_test`, tính `accuracy = số đúng / tổng số test`.
5. In ma trận nhầm lẫn để biết mô hình sai ở nhóm nào. Trong bài vỡ nợ, bỏ sót người thật sự vỡ nợ có thể nghiêm trọng hơn dự đoán nhầm một người không vỡ nợ.

```python
from sklearn.metrics import accuracy_score, confusion_matrix

y_pred = model.predict(X_test)
print('Accuracy:', accuracy_score(y_test, y_pred))
print('Ma trận nhầm lẫn, thứ tự nhãn [0, 1]:')
print(confusion_matrix(y_test, y_pred, labels=[0, 1]))
```

**Cách đọc:** `confusion_matrix(..., labels=[0, 1])` có **hàng là nhãn thật**, **cột là nhãn dự đoán**. Ô `[0, 1]` là người **thật sự vỡ nợ** nhưng bị dự đoán **không vỡ nợ**. Đây là lỗi cần nhìn riêng thay vì chỉ báo một con số accuracy.

## Đọc ma trận nhầm lẫn qua một ví dụ

Giả sử (số liệu minh họa, không phải của notebook) tập test có 20 người: 6 người thật sự vỡ nợ và 14 người không vỡ nợ. Mô hình cho ma trận:

| | Dự đoán vỡ nợ (0) | Dự đoán không vỡ nợ (1) |
| --- | --- | --- |
| **Thật sự vỡ nợ (0)** | 4 | 2 |
| **Thật sự không vỡ nợ (1)** | 1 | 13 |

- **Accuracy** $= (4 + 13)/20 = 17/20 = 85\%$.
- **2 người vỡ nợ bị bỏ sót** (ô hàng 0, cột 1): mô hình tưởng họ trả được nợ. Đây là sai sót đắt nhất với ngân hàng.
- **1 người trả được nợ bị nghi vỡ nợ** (ô hàng 1, cột 0): ngân hàng từ chối nhầm.

Hai độ đo thường đi kèm, tính cho nhóm "vỡ nợ":

| Độ đo | Công thức | Trong ví dụ | Trả lời câu hỏi |
| --- | --- | --- | --- |
| **Precision** | đúng / tất cả bị dự đoán là vỡ nợ | $4/(4 + 1) = 80\%$ | Trong số người mô hình báo "vỡ nợ", bao nhiêu người thật sự vỡ nợ? |
| **Recall** | đúng / tất cả người thật sự vỡ nợ | $4/(4 + 2) \approx 66{,}7\%$ | Trong số người thật sự vỡ nợ, mô hình tìm ra được bao nhiêu? |

Accuracy 85% nghe tốt, nhưng recall chỉ khoảng 67% nghĩa là cứ 3 người vỡ nợ thì 1 người lọt lưới. Vì vậy phải nhìn cả ma trận chứ không chỉ accuracy.

## Những chỗ dễ nhầm

- **Đọc ngược hàng và cột.** Hàng là nhãn thật, cột là nhãn dự đoán.
- **Đổi thứ tự 8 cột** giữa train và test.
- **Chuẩn hóa bằng trung bình của cả tập test.**
- **Chỉ báo accuracy** khi một nhóm quá ít.
- **Nhầm quy ước nhãn:** ở bài này 0 là vỡ nợ.

## Tóm tắt

- Bài có 8 đặc trưng nên có 1 bias và 8 trọng số; thứ tự cột phải giống nhau ở train và test.
- Đánh giá trên test bằng accuracy và ma trận nhầm lẫn.
- Precision và recall cho biết mô hình sai ở nhóm nào; recall thấp nghĩa là bỏ sót nhiều người vỡ nợ.

## Tự kiểm tra

1. Test có 20 người và mô hình đúng 17 người. Accuracy là bao nhiêu và vì sao vẫn phải xem 3 người sai?
2. Trong ma trận ở trên, ô `[0, 1]` nghĩa là gì?
3. Tính recall của nhóm vỡ nợ nếu ma trận là $\begin{pmatrix} 5 & 1 \\ 2 & 12 \end{pmatrix}$ (hàng là nhãn thật 0 và 1, cột là nhãn dự đoán 0 và 1).

**Đáp án.** (1) $17/20 = 85\%$. Phải xem 3 người sai thuộc nhóm nào, vì bỏ sót người vỡ nợ nghiêm trọng hơn từ chối nhầm. Không có số nào trong câu hỏi cho phép suy ra accuracy thật của notebook; phải chạy mô hình trên dữ liệu của notebook. (2) Người thật sự vỡ nợ nhưng bị dự đoán không vỡ nợ. (3) Recall $= 5/(5 + 1) = 5/6 \approx 83\%$.

**Nguồn:** Yêu cầu Logistic Regression 8 cột trong tin nhắn Tùng ở nhóm lớp; [hướng dẫn Logistic Regression của scikit-learn](https://scikit-learn.org/stable/modules/linear_model.html#logistic-regression).
