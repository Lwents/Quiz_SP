# Thực hành tuần 2: so sánh ba cách giải hồi quy

**Mục tiêu:** Biết khi nào dùng công thức ma trận, thư viện và Gradient Descent; kiểm tra cả ba cách có cho dự đoán tương tự hay không.

## Ôn lại kiến thức cần có

- **Hồi quy tuyến tính** (bài trước): mô hình $\hat y = w_0 + w_1 x_1 + \dots$; huấn luyện là tìm $w$ sao cho sai số bình phương trung bình nhỏ nhất.
- **Gradient Descent**: sửa $w$ từng bước nhỏ ngược hướng gradient, với learning rate $\eta$.
- **Cột số 1** trong `X` giúp học hệ số tự do $w_0$ (còn gọi là bias).
- **Phép nhân ma trận và nghịch đảo.** Ma trận nghịch đảo $A^{-1}$ là ma trận mà $A^{-1}A$ cho ma trận đơn vị. Không phải ma trận nào cũng có nghịch đảo; **giả nghịch đảo** (pseudo-inverse, viết `pinv`) là phiên bản dùng được cả khi không có nghịch đảo thông thường.

## Cùng một bài toán, ba con đường

Bài CO₂ có dữ liệu `X` và `y`. Ta có thể tìm trọng số bằng:

1. **Giả nghịch đảo ma trận** (`pinv`): tính thẳng ra đáp án bằng một công thức.
2. **scikit-learn**: để thư viện tự ước lượng.
3. **Gradient Descent**: tự lặp từng bước.

Cả ba cùng tối ưu sai số bình phương trong ví dụ cơ bản, nhưng cách tính khác nhau.

| Cách | Ý tưởng | Khi học cần nhìn gì? |
| --- | --- | --- |
| `pinv` | Tính nghiệm từ toàn bộ bảng dữ liệu, không lặp | Nhớ thêm cột 1 để có bias |
| `LinearRegression` | Thư viện giải bài toán hồi quy | Đọc `intercept_`, `coef_` và thứ tự cột |
| Gradient Descent | Sửa trọng số lặp từng bước | Theo dõi learning rate, chuẩn hóa và số epoch |

Công thức của cách thứ nhất là $w = X^{+} y$, trong đó $X^{+}$ là giả nghịch đảo của `X` (đã thêm cột 1). Nó cho nghiệm tối ưu trong một bước.

## Ví dụ nhỏ: ba cách cho cùng một đáp án

Dữ liệu: bốn điểm $(x, y) = (1; 2{,}1),\ (2; 2{,}9),\ (3; 4{,}2),\ (4; 4{,}8)$. Mô hình $\hat y = w_0 + w_1x$.

| Cách | Kết quả $(w_0,\ w_1)$ | Dự đoán tại $x = 5$ |
| --- | --- | --- |
| `pinv` | $(1{,}15;\ 0{,}94)$ | $1{,}15 + 0{,}94 \times 5 = 5{,}85$ |
| `LinearRegression` | `intercept_` = 1,15 và `coef_` = 0,94 | 5,85 |
| Gradient Descent, $\eta = 0{,}1$, 1000 epoch | $(1{,}15;\ 0{,}94)$ | 5,85 |

Ba cách giống nhau vì cùng giải một bài toán tối ưu. Còn nếu chỉ chạy Gradient Descent **20 epoch**, ta được $w \approx (0{,}60;\ 1{,}13)$: chưa hội tụ nên kết quả khác. Đó là lý do khi ba cách lệch nhau thì trước hết hãy xem số epoch và learning rate.

## Bài trong notebook ngày 18/09

Notebook thực hành ngày 18/09 trong Downloads có **hai bài**: dự đoán CO₂ từ `Volume, Weight` và ước lượng cân nặng từ chiều cao. Ở mỗi bài, nó in trọng số và một dự đoán bằng cả ba cách. Đây là cách kiểm tra tốt: nếu một cách cho kết quả quá khác, hãy xem phép chuẩn hóa và cột bias trước khi kết luận thuật toán sai.

## Làm bài CO₂ mà không lẫn cột

1. Viết ra giấy `X[:,0] = Volume`, `X[:,1] = Weight` theo notebook đang dùng.
2. Đầu vào xe mới là `[2300, 1300]` **theo đúng hai cột ấy**. Nếu bạn đang làm theo W3Schools, trang đó đặt cột là `[Weight, Volume]`, nên phải đổi thứ tự cho khớp.
3. In ba vector trọng số và ba giá trị dự đoán. Chênh lệch vài chữ số thập phân có thể do số vòng lặp. Chênh lệch lớn thường là lỗi thứ tự cột hoặc chưa quy đổi trọng số sau khi chuẩn hóa.
4. Giữ lại vài xe làm test; so dự đoán với CO₂ thật để đánh giá, không chỉ xem một xe mới.

## Những chỗ dễ nhầm

- **Quên cột số 1** ở `pinv` và Gradient Descent trong khi `LinearRegression` tự thêm bias.
- **Chuẩn hóa dữ liệu rồi so trọng số** với bản không chuẩn hóa: hai vector trọng số có thể khác nhau dù cùng dự đoán, vì mỗi cột đã đổi thang.
- **Kết luận từ một xe mới.** Một con số "đẹp" chưa nói lên mô hình nào tốt hơn.

## Tóm tắt

- `pinv`, `LinearRegression` và Gradient Descent cùng giải một bài hồi quy; `pinv` và thư viện cho nghiệm tối ưu ngay, còn Gradient Descent cần đủ số vòng.
- Nếu ba kết quả lệch nhau, kiểm tra cột bias, thứ tự cột, chuẩn hóa, learning rate và số epoch.
- Đánh giá bằng một tập test có đáp án, không bằng cảm giác.

## Tự kiểm tra

1. Vì sao không nên nói "mô hình thứ ba tốt hơn" chỉ vì nó ra một số CO₂ đẹp hơn?
2. Gradient Descent chạy 20 epoch cho kết quả khác `LinearRegression`. Bạn kiểm tra gì trước?
3. Vì sao `pinv` cần thêm cột số 1 vào `X` còn `LinearRegression` thì không cần?

**Đáp án.** (1) Vì **chưa có nhãn thật của xe mới** để biết số nào gần thực tế hơn. Ta cần so trên một tập test có đáp án. (2) Số epoch có đủ chưa và learning rate có hợp lý không; tăng số epoch rồi chạy lại. (3) `pinv` chỉ tính trên đúng ma trận ta đưa vào nên phải tự thêm cột 1 để có hệ số tự do. `LinearRegression` tự thêm hệ số tự do và báo ở `intercept_`.

**Liên hệ lớp:** Phạm Thọ Hoàn gửi bài hồi quy nhiều biến; Tùng nhắc nộp bài Gradient Descent trên CST trước buổi học kế tiếp. [Ví dụ W3Schools](https://www.w3schools.com/python/python_ml_multiple_regression.asp).
