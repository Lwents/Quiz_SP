# Bài 15: Nhận biết và giảm overfitting

**Mục tiêu:** Phân biệt học thuộc với học được quy luật, đọc chênh lệch train/validation và chọn cách xử lý mà không dùng test để tinh chỉnh.

## Ôn lại kiến thức cần có

- **Train, validation và test** (bài *Học và kiểm tra*): train để học, validation để chọn mô hình, test chỉ chấm cuối.
- **Hàm mất mát (loss):** con số đo mô hình sai bao nhiêu; càng nhỏ càng tốt.
- **Đa thức.** Đa thức bậc 1 là đường thẳng; bậc cao hơn là đường cong uốn lượn. Đa thức bậc $n - 1$ luôn có thể đi qua đúng $n$ điểm cho trước.
- **Trị tuyệt đối** $|w|$ và bình phương $w^2$ của một số (dùng cho regularization).
- **Trung bình cộng** của nhiều lần đo.

## Điểm cao trên bài đã luyện chưa đủ

Một học sinh có thể thuộc lời giải của bài mẫu nhưng lúng túng trước đề mới. Mô hình gặp **overfitting** (khớp quá mức) khi bám quá sát những chi tiết riêng, nhiễu hoặc lỗi của tập train nên dự đoán kém trên dữ liệu chưa từng thấy.

Mô hình quá đơn giản có thể **underfit** (khớp chưa đủ): làm kém cả trên train lẫn dữ liệu mới vì chưa biểu diễn được quy luật. Mục tiêu là mô hình nắm được mẫu chung, không phải ép nó trở nên phức tạp nhất.

## Ví dụ bằng số: đường cong đi qua mọi điểm

Có sáu điểm train đo được $(x, y)$: $(0; 0{,}2),\ (1; 2{,}5),\ (2; 3{,}6),\ (3; 6{,}4),\ (4; 7{,}7),\ (5; 10{,}3)$. Quy luật thật là $y \approx 2x$ cộng nhiễu nhỏ.

| Mô hình | Sai số trên 6 điểm train | Dự đoán tại $x = 6$ (đúng là khoảng 12) | Dự đoán tại $x = 7$ (khoảng 14) |
| --- | --- | --- | --- |
| Đường thẳng $y \approx 0{,}20 + 1{,}97x$ | khoảng 0,115 | 12,01 | 13,98 |
| Đa thức bậc 5 (đi qua đủ 6 điểm) | **0** | 35,1 | 133,2 |

Đa thức bậc 5 khớp hoàn hảo cả sáu điểm train nhưng **dự đoán xa thực tế rất nhiều** ngay ngoài các điểm đã học, vì nó đã học cả nhiễu. Đường thẳng đơn giản sai số train lớn hơn một chút nhưng **tổng quát** tốt hơn nhiều. Đó là overfitting.

## Đọc dấu hiệu bằng hai tập

| Kết quả | Train | Validation | Diễn giải thường gặp |
| --- | --- | --- | --- |
| Kém ở cả hai | Thấp | Thấp | Có thể underfit hoặc đặc trưng chưa đủ |
| Lệch rõ | Rất cao | Thấp hơn nhiều | Có thể overfit hoặc train và validation khác phân phối |
| Tốt gần nhau | Cao | Cao tương tự | Mô hình có vẻ khái quát tốt hơn; vẫn cần test độc lập |

Validation dùng để chọn mô hình, siêu tham số và thời điểm dừng. **Test** nên giữ riêng để đánh giá sau cùng. Nếu thử đi thử lại trên test rồi chọn kết quả cao nhất, test đã thành một phần của quá trình phát triển.

## Cách giảm overfitting

1. Thu thập thêm dữ liệu đại diện hoặc tăng cường dữ liệu theo phép biến đổi hợp lệ.
2. Dùng mô hình ít phức tạp hơn hoặc giảm số đặc trưng không cần thiết.
3. Thêm **regularization**: phạt trọng số quá lớn để mô hình bớt uốn lượn theo từng mẫu.
4. Dừng huấn luyện khi validation không còn cải thiện (**early stopping**).
5. Kiểm tra rò rỉ dữ liệu, trùng bản ghi và cách chia tập trước khi đổi thuật toán.

Dropout là một kỹ thuật thường dùng trong mạng nơ-ron, nhưng không phải thuốc chữa cho dữ liệu rò rỉ hoặc chia tập sai. Cần chẩn đoán nguyên nhân trước.

## Ví dụ cây quyết định

Một cây quyết định có thể tiếp tục tách cho tới khi mỗi lá chứa đúng một dòng train: điểm train gần như tuyệt đối nhưng cây đang ghi nhớ từng hồ sơ. Giới hạn độ sâu hoặc yêu cầu mỗi lá có nhiều mẫu hơn làm cây đơn giản lại; sau đó so sánh trên validation xem khả năng tổng quát có tăng không.

## Làm thử: chọn độ phức tạp bằng validation

Ba mô hình dự đoán cùng một dữ liệu cho kết quả loss sau:

| Mô hình | Loss train | Loss validation |
| --- | ---: | ---: |
| Đơn giản | 0,45 | 0,48 |
| Vừa | 0,18 | 0,24 |
| Rất phức tạp | 0,02 | 0,81 |

Mô hình rất phức tạp khớp train tốt nhất nhưng validation xấu nhất: dấu hiệu học thuộc hoặc tập train và validation khác nhau. Chọn mô hình "vừa" theo validation trong ví dụ này. Sau khi khóa lựa chọn, mới dùng test để ước lượng kết quả cuối.

### Cross-validation khi ít dữ liệu

Nếu chỉ có ít mẫu, **$k$-fold cross-validation** chia train thành $k$ phần: mỗi lượt giữ một phần làm validation và huấn luyện trên $k - 1$ phần còn lại. Ví dụ 100 mẫu, $k = 5$: mỗi lượt có 80 mẫu để học và 20 mẫu để kiểm tra. Năm lượt cho accuracy $0{,}82;\ 0{,}79;\ 0{,}85;\ 0{,}80;\ 0{,}84$, trung bình $0{,}82$. Lấy trung bình giúp quyết định bớt phụ thuộc vào một lần chia, nhưng tốn nhiều lần huấn luyện. Test cuối vẫn cần giữ ngoài vòng lựa chọn.

## Ba kiểu regularization dễ hiểu

- **Early stopping:** dừng khi loss validation ngừng cải thiện; giữ trọng số ở thời điểm validation tốt nhất.
- **L2 (weight decay):** thêm hình phạt $\lambda \sum w_j^2$ cho các trọng số lớn, khuyến khích mô hình dùng hệ số vừa phải.
- **L1:** phạt trị tuyệt đối $\lambda \sum |w_j|$; có thể đẩy một số hệ số về 0, tạo mô hình thưa hơn.

Hệ số $\lambda$ càng lớn thì hình phạt càng mạnh. Regularization quá yếu không ngăn được việc học nhiễu; quá mạnh làm mô hình mất cả quy luật thật và underfit. Chọn cường độ trên validation.

## Những chỗ dễ nhầm

- **Khoe accuracy trên tập train.** Phải báo kết quả validation hoặc test.
- **Chỉnh mô hình theo điểm test.** Test không còn độc lập.
- **Thêm độ phức tạp khi chưa cần.** Hãy thử mô hình đơn giản làm mốc.
- **Chữa overfitting bằng thuật toán mới trong khi lỗi nằm ở rò rỉ dữ liệu hoặc chia tập sai.**

## Tóm tắt

- Overfitting là học thuộc tập train, dự đoán kém với dữ liệu mới; underfit là chưa nắm quy luật.
- Dấu hiệu: train rất tốt nhưng validation kém hơn nhiều.
- Cách giảm: thêm dữ liệu, đơn giản hóa mô hình, regularization, early stopping, kiểm tra rò rỉ.
- Chọn mô hình bằng validation (hoặc cross-validation); giữ test cho báo cáo cuối.

## Tự kiểm tra

1. Train đạt 99%, validation đạt 65%. Nên khoe accuracy 99% không?
2. Nếu bạn chọn tham số bằng validation, tập nào nên để dành cho báo cáo cuối?
3. Đa thức bậc 5 đi qua đủ 6 điểm train nhưng dự đoán tệ ở điểm mới. Đây là underfit hay overfit?

**Đáp án.** (1) Không; cần tìm lý do chênh lệch và ưu tiên kết quả validation. (2) Test độc lập. (3) Overfit, vì mô hình khớp hoàn hảo cả nhiễu của tập train nên không tổng quát cho dữ liệu mới.

**Nguồn tham khảo:** [Bài 15 về overfitting](https://machinelearningcoban.com/).
