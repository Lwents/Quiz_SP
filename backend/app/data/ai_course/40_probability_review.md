# Bài 30: Ôn xác suất để hiểu mô hình

**Mục tiêu:** Đọc được xác suất có điều kiện và dùng Bayes để hiểu vì sao một kết quả dương tính chưa chắc đồng nghĩa với khả năng bệnh cao.

## Ôn lại kiến thức cần có

- **Xác suất của một sự kiện** (Toán 11): $P(A) = \dfrac{m}{n}$ với $m$ là số trường hợp thuận lợi và $n$ là tổng số trường hợp; luôn nằm giữa 0 và 1. Ví dụ tung xúc xắc, xác suất ra mặt 6 là $1/6$.
- **Phần trăm và phân số:** $1\% = 0{,}01 = 1/100$. Trong 10.000 người, 1% là 100 người.
- **Tần suất:** nếu 90 trên 100 người cho kết quả dương thì tần suất là $0{,}9$.
- **Xác suất của phần bù:** $P(\bar{A}) = 1 - P(A)$, với $\bar{A}$ là "không xảy ra $A$".
- **Quy tắc nhân:** hai sự kiện độc lập thì $P(A \cap B) = P(A) \cdot P(B)$, với $A \cap B$ là "cả $A$ và $B$ cùng xảy ra".

## Xác suất có điều kiện hỏi gì?

$P(A)$ là xác suất sự kiện $A$ xảy ra. $P(A \mid B)$ là xác suất $A$ **khi đã biết** $B$ xảy ra. Ví dụ, xác suất mưa khác với xác suất mưa khi biết trời nhiều mây: thông tin mây làm thay đổi dự đoán.

Hai sự kiện **độc lập** nếu biết một sự kiện xảy ra không làm đổi xác suất sự kiện kia. Trong học máy, không nên mặc định các đặc trưng độc lập; đó là một giả định cần nói rõ.

## Bayes đảo chiều câu hỏi

Ta thường biết một kết quả đo và muốn suy ra nguyên nhân. Bayes nối xác suất trước khi thấy kết quả với độ thường gặp của kết quả trong từng nhóm:

$$P(A \mid B) = \frac{P(B \mid A)\, P(A)}{P(B)}$$

Trong đó $A$ là điều cần biết (ví dụ "mắc bệnh") và $B$ là bằng chứng quan sát được (ví dụ "xét nghiệm dương"). Mẫu số $P(B)$ tính trên toàn bộ các trường hợp tạo ra $B$.

## Ví dụ 1: bệnh hiếm, xét nghiệm bắt 90%

Trong 10.000 người, giả sử 1% mắc bệnh. Xét nghiệm bắt được 90% người bệnh và báo dương tính giả ở 5% người khỏe.

| Nhóm | Số người | Kết quả dương tính dự kiến |
| --- | --- | --- |
| Mắc bệnh | 100 | 90 |
| Khỏe | 9.900 | 495 |

Trong $90 + 495 = 585$ kết quả dương tính, chỉ khoảng 90 người mắc bệnh:

$$P(B \mid D) = \frac{90}{585} \approx 15{,}4\%$$

Trong đó $B$ là "mắc bệnh" và $D$ là "xét nghiệm dương tính".

Xét nghiệm khá nhạy, nhưng bệnh hiếm nên số dương tính giả vẫn nhiều hơn số dương tính thật.

## Ví dụ 2: xét nghiệm bắt 99%

Cũng 10.000 người, 1% mắc bệnh (100 người bệnh, 9.900 người khỏe). Xét nghiệm bắt đúng 99% người bệnh nên có 99 dương thật. Tỷ lệ báo dương nhầm ở người khỏe là 5% nên có $9.900 \times 0{,}05 = 495$ dương nhầm.

Tổng số dương: $99 + 495 = 594$. Xác suất mắc bệnh khi dương là $99/594 \approx 16{,}7\%$, dù xét nghiệm bắt được tới 99% người bệnh. Đây là hệ quả của bệnh hiếm: số người khỏe rất lớn nên một tỷ lệ báo nhầm nhỏ vẫn tạo nhiều ca dương giả. Con số chỉ minh họa, không thay thế tư vấn y tế.

## Vì sao phải nhớ tỷ lệ ban đầu?

Xác suất mắc bệnh trong cộng đồng là **base rate** (tỷ lệ nền). Nếu chỉ nhìn "xét nghiệm đúng 90%" mà bỏ tỷ lệ bệnh trong cộng đồng, ta hiểu sai ý nghĩa một kết quả cá nhân. Cùng nguyên tắc áp dụng cho phát hiện gian lận hiếm hoặc thư rác trong hòm thư ít thư rác.

Để thấy tỷ lệ nền quan trọng, giữ nguyên xét nghiệm (bắt 90%, báo nhầm 5%) nhưng đổi tỷ lệ bệnh:

| Tỷ lệ bệnh | Dương thật (trên 10.000 người) | Dương nhầm | $P(B \mid D)$ |
| --- | --- | --- | --- |
| 1% | 90 | 495 | 15,4% |
| 10% | 900 | 450 | 66,7% |
| 50% | 4.500 | 250 | 94,7% |

Cùng một xét nghiệm, nhưng ý nghĩa của "dương tính" thay đổi rất nhiều theo tỷ lệ nền.

## Công thức cần nhớ

$P(A \mid B) = P(B \mid A)\,P(A)/P(B)$. $A$ là biến cố cần biết, $B$ là bằng chứng quan sát được. Luôn xác định rõ điều kiện sau dấu gạch đứng và kiểm tra mẫu số có tính trên toàn bộ các trường hợp tạo ra $B$ hay không. Đổi $P(A \mid B)$ thành $P(B \mid A)$ là lỗi rất thường gặp.

## Những chỗ dễ nhầm

- **Nhầm $P(A \mid B)$ với $P(B \mid A)$.** "Người bệnh thì dương 90%" khác "người dương thì bệnh 90%".
- **Bỏ qua tỷ lệ nền.**
- **Tính mẫu số chỉ trên người bệnh** thay vì trên tất cả người dương.
- **Mặc định các đặc trưng độc lập.**

## Tóm tắt

- $P(A \mid B)$ là xác suất $A$ khi đã biết $B$.
- Bayes: $P(A \mid B) = P(B \mid A)P(A)/P(B)$.
- Tỷ lệ nền quyết định ý nghĩa của một kết quả dương.
- Cách tính nhanh: dùng bảng số người (như hai ví dụ trên).

## Tự kiểm tra

1. Nếu lớp dương tính rất hiếm, một mô hình báo dương tính có chắc người ấy thuộc lớp dương không?
2. $P(A \mid B)$ hỏi xác suất nào?
3. Trong 1.000 email có 10% là thư rác. Bộ lọc bắt 80% thư rác và báo nhầm 10% thư thường. Một thư bị gắn cờ là thư rác với xác suất bao nhiêu?

**Đáp án.** (1) Không; cần biết tỷ lệ nền và tỷ lệ báo sai hoặc bắt đúng của mô hình. (2) Xác suất $A$ khi đã biết $B$ xảy ra. (3) 100 thư rác, bắt được 80; 900 thư thường, báo nhầm 90. Xác suất $= 80/(80 + 90) = 80/170 \approx 47{,}1\%$.

**Nguồn tham khảo:** [Bài 30 ôn xác suất](https://machinelearningcoban.com/).
