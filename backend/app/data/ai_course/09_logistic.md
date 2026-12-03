# Logistic Regression: dự đoán xác suất của một nhãn

**Mục tiêu:** Hiểu vì sao Logistic Regression là bài toán phân loại, ý nghĩa của sigmoid và cách đọc đúng xác suất.

## Ôn lại kiến thức cần có

- **Xác suất** là số từ 0 đến 1 đo khả năng xảy ra của một sự kiện (Toán 11). 0 là không thể, 1 là chắc chắn, 0,5 là khả năng ngang nhau. Hai sự kiện đối nhau có xác suất cộng lại bằng 1: nếu xác suất "không vỡ nợ" là 0,73 thì xác suất "vỡ nợ" là $1 - 0{,}73 = 0{,}27$.
- **Hàm mũ.** $e \approx 2{,}718$ là một hằng số đặc biệt trong toán học. $e^0 = 1$, $e^{x}$ luôn dương, và $e^{-x}$ rất nhỏ khi $x$ rất lớn.
- **Logarit tự nhiên** $\ln$ là hàm ngược của $e^x$. Ví dụ $\ln 1 = 0$ và $\ln(0{,}1) \approx -2{,}30$.
- **Điểm tuyến tính** (bài PLA): $z = w_0 + w_1x_1 + \dots$ là một số bất kỳ, có thể âm hoặc dương, rất lớn hay rất nhỏ.
- **Phân loại nhị phân:** chỉ có hai nhãn, quy ước là 0 hoặc 1.

## PLA còn thiếu điều gì?

PLA cho một **điểm** nằm phía nào của đường phân chia. Người học thường hỏi thêm: mô hình **tự tin đến mức nào**? Cùng là "duyệt", một khách nằm sát đường phân chia khác hẳn một khách nằm rất xa đường.

Logistic Regression giải quyết việc đó. Nó lấy điểm tuyến tính $z = w_0 + w_1x_1 + \dots$ rồi đưa qua hàm **sigmoid** để nhận một số trong khoảng từ 0 đến 1:

$$p = \frac{1}{1 + e^{-z}}$$

| $z$ | $-4$ | $-2$ | $-1$ | $0$ | $1$ | $2$ | $4$ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| $p$ | 0,018 | 0,119 | 0,269 | 0,5 | 0,731 | 0,881 | 0,982 |

- Nếu $z = 0$ thì $p = 0{,}5$.
- Nếu $z$ rất dương thì $p$ gần 1.
- Nếu $z$ rất âm thì $p$ gần 0.

Sigmoid giống một cái "vòi nén": dù $z$ lớn đến đâu thì $p$ cũng không vượt 1, và dù âm đến đâu cũng không dưới 0.

Dù tên có chữ "Regression", mô hình này thường dùng để **phân loại**. Số $p$ là xác suất ước lượng cho **một nhãn được quy ước trước**, không phải lượng CO₂ hay cân nặng.

## Mô hình học bằng cách nào?

Với mỗi khách, mô hình tính $p$ rồi so với nhãn thật. Nếu nhãn thật là 1 mà $p$ thấp thì mô hình sai nặng. Cách đo sai số quen thuộc là **mất mát cross-entropy**. Khi nhãn thật là $y = 1$, mất mát là $-\ln p$:

| $p$ cho nhãn đúng | Mất mát $-\ln p$ | Ý nghĩa |
| --- | --- | --- |
| 0,99 | 0,01 | Rất tự tin và đúng, gần như không bị phạt |
| 0,9 | 0,105 | Tự tin và đúng |
| 0,5 | 0,693 | Không chắc chắn |
| 0,1 | 2,303 | Tự tin vào đáp án sai, bị phạt nặng |

Huấn luyện là chọn $w$ để tổng mất mát này nhỏ nhất, thường bằng Gradient Descent (bài trước). Ý chính: mô hình bị phạt nặng khi **tự tin mà sai**.

## Đừng nhầm ý nghĩa nhãn

Trong tin bài Logistic Regression của lớp, **`y = 1` là không bị vỡ nợ**, **`y = 0` là vỡ nợ**. Do đó $P(y = 1)$ là xác suất *không* vỡ nợ. Nếu câu hỏi đòi "khả năng vỡ nợ", phải đọc **$P(y = 0)$**.

Với bài PLA trước, nhãn lại là `+1` và `-1` cho duyệt và từ chối. Hai bài **không dùng chung quy ước**.

`sklearn` sắp xếp xác suất theo `model.classes_`. Đừng mặc định "cột thứ hai luôn là vỡ nợ". Hãy kiểm tra nhãn trước:

```python
classes = list(model.classes_)
probabilities = model.predict_proba(X_new)[0]
print(dict(zip(classes, probabilities)))
```

Nếu `classes = [0, 1]` và đầu ra là `[0.27, 0.73]`, theo quy ước bài này mô hình ước lượng **27% vỡ nợ** và **73% không vỡ nợ**. Đây là kết quả minh họa để đọc mảng, không phải kết quả cho khách nào trong đề. Điểm tuyến tính tương ứng là $z \approx 1$, vì $p = 0{,}73$ ứng với $z \approx 1$ trong bảng trên.

## Từ xác suất sang quyết định

Ngưỡng thường dùng là 0,5: xác suất nhãn dương từ 0,5 trở lên thì dự đoán nhãn dương. Trong bối cảnh tín dụng, ngưỡng có thể phải điều chỉnh theo chi phí của hai loại sai sót (bỏ sót người vỡ nợ và từ chối nhầm người trả được nợ). Accuracy cao chưa đủ để quyết định ngưỡng.

## Những chỗ dễ nhầm

- **Đọc nhầm cột xác suất.** Cột thứ hai không phải lúc nào cũng là "vỡ nợ"; hãy in `classes_`.
- **Nhầm xác suất với điểm $z$.** $z$ có thể là $-3$ hay $10$, còn $p$ luôn nằm trong khoảng từ 0 đến 1.
- **Coi $p = 0{,}73$ là đảm bảo.** Đó chỉ là ước lượng của mô hình trên dữ liệu nó đã học.
- **Quên quy ước nhãn** giữa các bài (`+1/-1` ở PLA, `0/1` ở Logistic).

## Tóm tắt

- Logistic Regression: lấy $z$ rồi đưa qua sigmoid để có $p$ trong khoảng 0 đến 1.
- $p$ là xác suất của nhãn được quy ước; ở bài này $y = 1$ là không vỡ nợ.
- Mô hình bị phạt nặng khi tự tin vào đáp án sai; huấn luyện là giảm tổng mất mát.
- Ngưỡng 0,5 chỉ là mặc định, có thể đổi theo chi phí sai sót.

## Tự kiểm tra

1. Một khách có $z = 0$. Xác suất $p$ bằng bao nhiêu và mô hình nghiêng về nhãn nào?
2. Với `classes = [0, 1]`, `predict_proba` cho `[0.15, 0.85]`. Xác suất khách vỡ nợ là bao nhiêu?
3. Khách có nhãn thật $y = 1$, mô hình cho $p = 0{,}1$ (rất tự tin vào đáp án sai). Mất mát $-\ln p$ khoảng bao nhiêu và so với trường hợp $p = 0{,}9$ thì sao?

**Đáp án.** (1) $p = 1/(1 + e^{0}) = 0{,}5$, mô hình không nghiêng về nhãn nào. (2) Nhãn vỡ nợ là $y = 0$, nên xác suất vỡ nợ là 0,15, tức 15%. (3) Mất mát $-\ln 0{,}1 \approx 2{,}30$, lớn gấp khoảng 22 lần mất mát khi $p = 0{,}9$ (khoảng 0,105).

**Nguồn:** [Lộ trình Logistic Regression trên OLM](https://olm.vn/bg/tri-tue-nhan-tao) và [giải thích mô hình trong tài liệu scikit-learn](https://scikit-learn.org/stable/modules/linear_model.html#logistic-regression).
