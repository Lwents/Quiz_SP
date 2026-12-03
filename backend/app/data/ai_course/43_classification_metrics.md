# Bài 33: Đánh giá bộ phân loại ngoài accuracy

**Mục tiêu:** Tính precision, recall, specificity và F1 từ ma trận nhầm lẫn, rồi chọn chỉ số theo hậu quả của từng kiểu sai.

## Ôn lại kiến thức cần có

- **Tỷ lệ phần trăm:** $\dfrac{8}{10} = 0{,}8 = 80\%$.
- **Phân loại nhị phân:** mỗi mẫu thuộc lớp dương (ví dụ gian lận) hoặc lớp âm (bình thường).
- **Trung bình điều hòa** của hai số $a$ và $b$: $\dfrac{2ab}{a + b}$. Nó nhỏ khi một trong hai số nhỏ. Ví dụ $a = 1$, $b = 0{,}1$: trung bình cộng 0,55 nhưng điều hòa chỉ khoảng 0,18.
- **Ngưỡng:** mô hình cho điểm từ 0 đến 1; ta chọn ngưỡng để quyết định dương hay âm.
- **Tập test độc lập** (bài chia train và test): đo trên dữ liệu chưa dùng để huấn luyện.

## Accuracy có thể giấu lỗi nghiêm trọng

Trong 100 giao dịch có 12 giao dịch gian lận. Mô hình luôn nói "không gian lận" đạt 88% accuracy nhưng bắt được 0 giao dịch xấu. Cần mở **ma trận nhầm lẫn** (confusion matrix):

| | Dự đoán gian lận | Dự đoán bình thường |
| --- | --- | --- |
| **Thật sự gian lận** | TP = 8 | FN = 4 |
| **Thật sự bình thường** | FP = 2 | TN = 86 |

Mô hình đúng $8 + 86 = 94$ trên 100 dòng, nên accuracy là 94%.

- **TP** (dương thật): gian lận và bị gắn cờ.
- **FP** (dương giả, báo nhầm): bình thường nhưng bị gắn cờ.
- **FN** (âm giả, bỏ sót): gian lận nhưng không bị gắn cờ.
- **TN** (âm thật): bình thường và không bị gắn cờ.

Luôn ghi rõ lớp dương và thứ tự hàng, cột của ma trận để người khác không đọc ngược.

## Bốn chỉ số

| Chỉ số | Công thức | Ví dụ | Câu hỏi trả lời |
| --- | --- | --- | --- |
| Precision | $TP/(TP+FP)$ | $8/10 = 80\%$ | Trong các giao dịch bị gắn cờ, bao nhiêu là gian lận thật? |
| Recall | $TP/(TP+FN)$ | $8/12 \approx 66{,}7\%$ | Trong mọi giao dịch gian lận, bắt được bao nhiêu? |
| Specificity | $TN/(TN+FP)$ | $86/88 \approx 97{,}7\%$ | Trong giao dịch bình thường, nhận đúng bao nhiêu? |
| F1 | $\dfrac{2PR}{P+R}$ | khoảng $72{,}7\%$ | Cân bằng precision và recall |

Tính F1 chi tiết: $P = 0{,}8$, $R = 2/3$. $F1 = \dfrac{2 \times 0{,}8 \times 0{,}667}{0{,}8 + 0{,}667} = \dfrac{1{,}067}{1{,}467} \approx 0{,}727$.

F1 thấp khi một trong hai chỉ số thấp, nên hữu ích khi muốn cân bằng; nó không tính trực tiếp chi phí tiền bạc hay mức độ nghiêm trọng của từng lỗi.

## Ngưỡng tạo đánh đổi giữa precision và recall

Mười mẫu có điểm do mô hình cho và nhãn thật (1 là dương):

| Điểm | 0,95 | 0,90 | 0,80 | 0,70 | 0,60 | 0,45 | 0,40 | 0,30 | 0,20 | 0,10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Nhãn thật | 1 | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |

Có 4 mẫu dương. Gắn cờ những mẫu có điểm từ ngưỡng trở lên:

| Ngưỡng | TP | FP | FN | TN | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0,75 | 2 | 1 | 2 | 5 | 0,667 | 0,500 | 0,571 |
| 0,50 | 3 | 2 | 1 | 4 | 0,600 | 0,750 | 0,667 |
| 0,35 | 4 | 3 | 0 | 3 | 0,571 | 1,000 | 0,727 |

Hạ ngưỡng thì recall tăng (bắt thêm mẫu dương) nhưng precision có thể giảm (báo nhầm nhiều hơn). Nâng ngưỡng thì cảnh báo ít và thường chính xác hơn, nhưng bỏ sót nhiều hơn. Không có ngưỡng tốt nhất chung: nhóm vận hành cần quyết định họ chịu được bao nhiêu ca báo nhầm và bỏ sót.

## Chọn chỉ số theo việc cần làm

Nếu bỏ sót nguy hiểm, như không phát hiện sự cố hoặc bệnh, ưu tiên recall. Nếu mỗi cảnh báo đều tốn công điều tra, precision cũng quan trọng. **ROC-AUC** tóm tắt khả năng xếp hạng mẫu dương cao hơn mẫu âm qua nhiều ngưỡng, nhưng không cho biết ngưỡng nào nên dùng trong vận hành.

Hãy xem thêm kết quả theo từng nhóm, baseline đơn giản, cách chia dữ liệu và chi phí lỗi. Không có một chỉ số duy nhất phù hợp với mọi sản phẩm.

## Báo cáo để người khác kiểm tra được

Ghi rõ lớp dương, ma trận nhầm lẫn, ngưỡng, cách chia tập và số mẫu. Nếu dữ liệu lệch lớp, so với baseline luôn đoán lớp phổ biến. Khi chọn ngưỡng, dùng validation; tập test chỉ dùng báo cáo cuối. Nếu lớp dương hiếm, đường cong precision-recall thường cho thấy đánh đổi thực tế rõ hơn accuracy đơn lẻ.

## Những chỗ dễ nhầm

- **Chỉ nhìn accuracy** khi lớp dương hiếm.
- **Nhầm precision với recall.** Precision chia cho số cảnh báo; recall chia cho số ca thật.
- **Chọn ngưỡng trên tập test.**
- **Không ghi rõ lớp dương.**

## Tóm tắt

- Ma trận nhầm lẫn gồm TP, FP, FN, TN.
- Precision $= TP/(TP+FP)$; recall $= TP/(TP+FN)$; specificity $= TN/(TN+FP)$; F1 là trung bình điều hòa của precision và recall.
- Đổi ngưỡng tạo đánh đổi giữa precision và recall.
- Chọn chỉ số theo hậu quả của từng loại lỗi.

## Tự kiểm tra

1. Có 20 ca bệnh thật, mô hình tìm được 15. Recall là bao nhiêu?
2. Mô hình báo 18 ca dương nhưng chỉ 15 đúng. Precision là bao nhiêu?
3. Tính F1 từ hai kết quả trên.

**Đáp án.** (1) $15/20 = 75\%$. (2) $15/18 \approx 83{,}3\%$. (3) $F1 = \dfrac{2 \times 0{,}833 \times 0{,}75}{0{,}833 + 0{,}75} = \dfrac{1{,}25}{1{,}583} \approx 0{,}789$.

**Nguồn tham khảo:** [Bài 33 về đánh giá hệ thống phân lớp](https://machinelearningcoban.com/) và [tài liệu đánh giá mô hình của scikit-learn](https://scikit-learn.org/stable/modules/model_evaluation.html).
