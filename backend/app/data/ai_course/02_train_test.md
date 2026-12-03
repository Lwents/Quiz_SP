# Học và kiểm tra: vì sao cần tách dữ liệu?

**Mục tiêu:** Phân biệt dữ liệu huấn luyện với dữ liệu kiểm thử, tránh nhìn trước đáp án và hiểu độ chính xác có nghĩa gì.

## Ôn lại kiến thức cần có

- **Phân số và phần trăm.** $8/10 = 0{,}8 = 80\%$. Muốn đổi phân số ra phần trăm, ta chia rồi nhân 100.
- **Trung bình cộng** của một dãy số là tổng chia cho số phần tử. Trung bình của $10, 20, 30$ là $(10 + 20 + 30) / 3 = 20$.
- **Độ lệch chuẩn** đo các giá trị tản ra quanh trung bình nhiều hay ít. Công thức: $\sigma = \sqrt{\dfrac{1}{N}\sum (x_i - \bar x)^2}$, với $\bar x$ là trung bình. Với dãy $10, 20, 30$ thì $\sigma = \sqrt{200/3} \approx 8{,}17$.
- **Mẫu và nhãn** (bài trước): một hàng của bảng là một mẫu, đáp án của mẫu đó là nhãn.

## Hình dung như ôn thi

Bạn làm 20 bài mẫu rồi nhớ đáp án. Nếu được kiểm tra lại bằng đúng 20 bài đó, điểm cao chưa chứng minh bạn giải được bài **mới**. Mô hình học máy cũng vậy:

- **Tập huấn luyện** (`train`) dùng để tìm tham số, giống bài mẫu bạn được xem đáp án.
- **Tập kiểm thử** (`test`) được **để riêng** cho lần đánh giá cuối, giống bài thi thật chưa từng thấy.

Trong bài PLA thầy giao, mô hình học từ **20 khách hàng**, rồi thử trên **10 khách hàng độc lập**. Không được dùng nhãn của 10 khách hàng kiểm thử để sửa mô hình trước khi báo điểm kiểm thử.

## Quy trình ngắn nhất

1. Xác định các cột đầu vào `X` và cột nhãn `y`.
2. Tách các hàng thành `X_train`, `y_train`, `X_test`, `y_test`.
3. Nếu cần chuẩn hóa thang đo, **học** giá trị trung bình và độ lệch chuẩn trên `X_train`, rồi áp dụng lại đúng phép đổi đó cho `X_test`.
4. Gọi `fit(X_train, y_train)` để học.
5. Gọi `predict(X_test)` rồi so với `y_test`.

### Vì sao bước 3 phải làm như vậy?

Chuẩn hóa một giá trị $x$ nghĩa là đổi nó thành $z = (x - \bar x) / \sigma$. Giả sử cột thu nhập của tập train là $10, 20, 30$, nên $\bar x = 20$ và $\sigma \approx 8{,}17$. Một khách ở tập test có thu nhập 25 sẽ được đổi thành $z = (25 - 20) / 8{,}17 \approx 0{,}61$. Ta dùng $\bar x$ và $\sigma$ của **tập train** cho mọi tập.

Nếu ta tính trung bình trên **cả tập kiểm thử** rồi mới học, thông tin từ bài kiểm tra đã lọt vào quá trình huấn luyện. Đó gọi là **rò rỉ dữ liệu** (data leakage): điểm kiểm thử đẹp hơn thực tế và không còn đáng tin.

Với bài thực hành đã cho sẵn quy tắc "chia điểm tín dụng cho 100", ta dùng cùng một quy tắc cho cả hai tập.

## Độ chính xác là gì?

Nếu mô hình dự đoán đúng 8 trong 10 khách hàng kiểm thử thì $\text{accuracy}_{test} = 8/10 = 80\%$. Đây là tỷ lệ đúng **trên đúng 10 mẫu ấy**. Nó không phải lời hứa rằng mọi khách hàng mới sẽ đúng 80%.

**Cạm bẫy của accuracy.** Có 100 khách, 95 người được duyệt. Một mô hình lúc nào cũng nói "duyệt" đã đạt $95/100 = 95\%$ accuracy, nhưng nó bỏ sót toàn bộ 5 trường hợp quan trọng. Vì vậy bài phân loại còn xem **ma trận nhầm lẫn**, **precision** và **recall**. Ta sẽ giải thích ở bài đánh giá Logistic Regression.

## Những chỗ dễ nhầm

- **Đánh giá trên tập train.** Điểm cao trên chính dữ liệu đã học chưa nói lên khả năng với dữ liệu mới.
- **Tính trung bình trên cả tập test** (rò rỉ dữ liệu).
- **Chỉnh mô hình theo điểm test nhiều lần.** Khi đó tập test không còn độc lập.
- **Tin vào accuracy khi các nhóm lệch nhau nhiều.**

## Tóm tắt

- Chia dữ liệu thành tập huấn luyện (để học) và tập kiểm thử (để chấm cuối).
- Mọi phép chuẩn hóa chỉ được học từ tập train, rồi áp dụng lại cho tập test.
- Accuracy là tỷ lệ đoán đúng trên đúng tập test đó, và có thể gây hiểu nhầm khi các nhóm lệch.

## Tự kiểm tra

1. Bạn chạy mô hình 10 lần trên tập test, mỗi lần sửa tham số cho điểm test cao hơn. Tập ấy có còn là kiểm thử độc lập không?
2. Mô hình dự đoán đúng 17 trên 20 mẫu test. Accuracy là bao nhiêu?
3. Vì sao không nên tính trung bình để chuẩn hóa trên cả tập test?

**Đáp án.** (1) **Không.** Nó đã trở thành tập dùng để chọn mô hình. Muốn ước lượng kết quả cuối cùng, cần một tập kiểm thử mới. (2) $17/20 = 85\%$. (3) Vì như vậy thông tin của tập test đã lọt vào quá trình huấn luyện (rò rỉ dữ liệu), làm điểm kiểm thử trông tốt hơn thực tế.

**Liên hệ bài trên lớp:** Bài thực hành PLA tuần 3 yêu cầu tách 20 mẫu train và 10 mẫu test; phần Logistic Regression cũng hỏi kết quả trên `X_test, y_test`.
