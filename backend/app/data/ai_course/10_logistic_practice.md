# Thực hành Logistic Regression với 2 đặc trưng

**Mục tiêu:** Đọc notebook Tùng gửi, in hệ số sau huấn luyện và tính đúng xác suất vỡ nợ của khách hàng mới.

## Ôn lại kiến thức cần có

- **Sigmoid** (bài trước): $p = 1 / (1 + e^{-z})$ biến điểm $z$ thành xác suất trong khoảng 0 đến 1.
- **Quy ước nhãn của bài này:** `y = 1` là không vỡ nợ, `y = 0` là vỡ nợ. Xác suất vỡ nợ là $P(y = 0) = 1 - P(y = 1)$.
- **Chuẩn hóa thang đo:** nếu điểm tín dụng được chia 100 khi huấn luyện thì khách mới cũng phải chia 100.
- **Thứ tự cột** của `X`: hệ số `coef_[0]` thuộc cột đầu, `coef_[1]` thuộc cột thứ hai.

## Bài Tùng gửi cho nhóm

Notebook Google Colab về Logistic Regression đặt các câu hỏi:

1. Hiển thị giá trị các tham số sau huấn luyện.
2. Với khách có **thu nhập 32** và **điểm tín dụng 400**, mô hình dự đoán bao nhiêu phần trăm khả năng vỡ nợ.
3. Đánh giá sai số trên dữ liệu thật.

[Mở notebook Colab được chia sẻ trong nhóm](https://colab.research.google.com/drive/1UOhgooUFajbnTgdZHw5-7nmkOeNWBzFk?usp=sharing). Nếu Google yêu cầu quyền, dùng tài khoản được cấp quyền trong lớp. Bài học này vẫn có thể đọc mà không cần mở notebook.

## Làm chậm từng bước để tránh sai

1. Xác định thứ tự hai cột trong notebook: `[income, credit_score]` hay `[credit_score, income]`. Hai số `[32, 400]` chỉ đúng nếu thứ tự là thu nhập trước, điểm sau.
2. Tìm dòng đổi thang đo. Nếu `credit_score` được chia 100 khi train thì khách mới phải nhập `[32, 4.0]`, không phải `[32, 400]`.
3. Sau `fit`, in `intercept_` và `coef_`. `intercept_` là bias, `coef_` chứa trọng số theo đúng thứ tự cột của `X`.
4. In `model.classes_`; đọc `predict_proba` theo đúng **nhãn vỡ nợ** của notebook. Nếu `0 = vỡ nợ`, lấy cột xác suất tương ứng nhãn 0. Nếu notebook dùng quy ước khác, làm theo quy ước ấy và viết rõ trong bài.
5. Đánh giá trên mẫu có nhãn thật chưa dùng train. Báo tỷ lệ sai, không chỉ một xác suất của khách mới.

```python
# Giả sử X_new đã được đổi thang đo y hệt dữ liệu train.
print('Lớp:', model.classes_)
print('Bias:', model.intercept_)
print('Trọng số:', model.coef_)
proba = model.predict_proba(X_new)[0]
for label, value in zip(model.classes_, proba):
    print(f'P(y={label}) = {value:.2%}')
```

## Tính tay để kiểm tra kết quả của máy

Để hiểu `predict_proba` làm gì, ta tự tính một ví dụ. Giả sử (các số này tự đặt, **không phải** kết quả của notebook) sau khi huấn luyện, mô hình học được:

- $w_0 = -2$ (bias)
- $w_1 = 0{,}05$ cho `income`
- $w_2 = 0{,}6$ cho `credit_score / 100`

Với khách `[32, 4.0]` (đã chia 100):

$$z = -2 + 0{,}05 \times 32 + 0{,}6 \times 4 = -2 + 1{,}6 + 2{,}4 = 2$$

$$P(y = 1) = \frac{1}{1 + e^{-2}} \approx 0{,}881 \qquad P(y = 0) = 1 - 0{,}881 \approx 0{,}119$$

Với quy ước của bài này, mô hình giả định ở trên ước lượng khoảng **88,1% không vỡ nợ** và **11,9% vỡ nợ**. Với `classes = [0, 1]` thì cột đầu của `predict_proba` là nhãn 0 (vỡ nợ) và cột sau là nhãn 1 (không vỡ nợ). Nếu bạn lấy nhầm cột sau làm "xác suất vỡ nợ" thì sẽ báo 88,1%, sai hoàn toàn so với 11,9%.

Để kiểm tra kết quả thật của bạn: lấy `intercept_` và `coef_` in ra, tự tính $z$ theo cách trên rồi so với `predict_proba`. Hai số phải khớp nhau.

## Lưu ý quan trọng

Không thể trả lời bằng một con số phần trăm chính xác chỉ từ `(32, 400)`. Còn cần **trọng số đã học, thứ tự cột, phép chuẩn hóa và ý nghĩa nhãn**. Nếu hai bạn cho ra hai tỷ lệ khác nhau, hãy so bốn điều này trước khi tranh luận về thuật toán.

## Những chỗ dễ nhầm

- **Nhập `[32, 400]` trong khi mô hình học trên điểm tín dụng chia 100.**
- **Đọc nhầm cột xác suất** (cột đầu là nhãn 0 hay nhãn 1 tùy `classes_`).
- **Đổi chỗ hai cột** khi nhập khách mới.
- **Chỉ báo xác suất của một khách** mà không đánh giá trên tập test.

## Tóm tắt

- Làm theo thứ tự: kiểm tra thứ tự cột, kiểm tra phép đổi thang, in `intercept_` và `coef_`, đọc `predict_proba` theo `classes_`.
- Có thể tự tính $z$ và sigmoid để kiểm tra kết quả của máy.
- Câu trả lời cần ghi rõ bốn điều: trọng số, thứ tự cột, phép chuẩn hóa, ý nghĩa nhãn.

## Tự kiểm tra

1. Mô hình học trên điểm tín dụng đã chia 100. Với khách có điểm tín dụng 400, giá trị nào đưa vào?
2. Với $z = 0$ trong ví dụ trên, xác suất vỡ nợ là bao nhiêu?
3. Vì sao chỉ có một xác suất cho khách `(32, 400)` thì chưa đủ để báo cáo?

**Đáp án.** (1) $4{,}0$. (2) $P(y = 1) = 0{,}5$ nên $P(y = 0) = 0{,}5$, tức 50%. (3) Vì chưa biết mô hình đánh giá tốt đến đâu trên dữ liệu thật; cần báo thêm tỷ lệ sai trên tập test, trọng số, thứ tự cột và quy ước nhãn.
