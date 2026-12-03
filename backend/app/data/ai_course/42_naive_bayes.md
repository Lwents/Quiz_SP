# Bài 32: Naive Bayes phân loại bằng xác suất

**Mục tiêu:** Dùng định lý Bayes để so sánh xác suất một mẫu thuộc từng lớp và giải thích giả định "ngây thơ" của thuật toán.

## Ôn lại kiến thức cần có

- **Định lý Bayes** (bài trước): $P(A \mid B) = \dfrac{P(B \mid A)\, P(A)}{P(B)}$.
- **Xác suất độc lập:** nếu hai sự kiện độc lập thì $P(A \cap B) = P(A) \cdot P(B)$.
- **Tần suất:** xác suất một từ xuất hiện trong lớp thường ước lượng bằng số lần đếm chia cho tổng số từ của lớp.
- **Chuẩn hóa:** chia từng điểm cho tổng các điểm để được xác suất cộng lại bằng 1.
- **Chia cho 0:** không có nghĩa; xác suất bằng 0 làm cả tích bằng 0.

## Từ từ ngữ trong email tới xác suất thư rác

Gọi $S$ là lớp thư rác, $H$ là thư bình thường, $W$ là thư có từ "trúng thưởng". Ta muốn biết $P(S \mid W)$: xác suất thư rác khi đã thấy từ đó.

Giả sử 20% thư là rác; từ "trúng thưởng" xuất hiện ở 50% thư rác và 5% thư bình thường. So sánh hai điểm:

$$s_S = P(S)\,P(W \mid S) = 0{,}20 \times 0{,}50 = 0{,}10$$

$$s_H = P(H)\,P(W \mid H) = 0{,}80 \times 0{,}05 = 0{,}04$$

Trong đó $s_S$ là điểm của lớp thư rác và $s_H$ là điểm của lớp thư thường.

Chuẩn hóa: xác suất thư rác là $0{,}10/(0{,}10 + 0{,}04) = 0{,}714$, tức 71,4% theo đúng các số minh họa.

## Hai dấu hiệu: vì sao "naive"?

Khi có nhiều đặc trưng, Naive Bayes giả sử chúng **độc lập sau khi đã biết lớp**. Thêm từ "link": xuất hiện ở 40% thư rác và 10% thư thường. Với email có cả hai từ, nhân các xác suất:

$$s_S = 0{,}20 \times 0{,}50 \times 0{,}40 = 0{,}040$$

$$s_H = 0{,}80 \times 0{,}05 \times 0{,}10 = 0{,}004$$

Chuẩn hóa: $0{,}040/(0{,}040 + 0{,}004) \approx 0{,}909$, tức khoảng 90,9%. Trong dữ liệu thật, các từ có thể đi cùng nhau nên phép nhân độc lập có thể tự tin quá mức. Dù giả định không chính xác hoàn toàn, phép tính đơn giản vẫn thường hữu ích.

## Ví dụ đếm từ trong một kho nhỏ

Năm email huấn luyện (đã bỏ từ phổ biến):

| Email | Nội dung | Lớp |
| --- | --- | --- |
| 1 | win prize | rác |
| 2 | win link now | rác |
| 3 | meeting now | thường |
| 4 | report link | thường |
| 5 | lunch now | thường |

Từ vựng có $V = 7$ từ: link, lunch, meeting, now, prize, report, win. Lớp rác có tổng $N = 5$ từ (win×2, prize, link, now); lớp thường có $N = 6$ từ (meeting, now×2, report, link, lunch). Tiên nghiệm: $P(S) = 2/5 = 0{,}4$ và $P(H) = 3/5 = 0{,}6$.

Phân loại email mới "win now".

**Nếu không làm trơn:** từ "win" chưa từng xuất hiện trong thư thường, nên $P(\text{win} \mid H) = 0$, điểm thường bằng 0 và email bị xếp rác với xác suất 100%, dù "now" xuất hiện ở thư thường nhiều.

**Làm trơn Laplace** (cộng 1 vào mọi lần đếm, cộng $V$ vào mẫu số): $P(w \mid k) = \dfrac{c + 1}{N + V}$ với $c$ là số lần từ $w$ xuất hiện trong lớp $k$.

| | Rác | Thường |
| --- | --- | --- |
| Xác suất của "win" trong lớp | $(2+1)/(5+7) = 0{,}25$ | $(0+1)/(6+7) \approx 0{,}077$ |
| Xác suất của "now" trong lớp | $(1+1)/(5+7) \approx 0{,}167$ | $(2+1)/(6+7) \approx 0{,}231$ |
| Điểm = tiên nghiệm nhân tích | $0{,}4 \times 0{,}25 \times 0{,}167 \approx 0{,}0167$ | $0{,}6 \times 0{,}077 \times 0{,}231 \approx 0{,}0107$ |

Xác suất rác $= 0{,}0167/(0{,}0167 + 0{,}0107) \approx 0{,}61$. Kết quả trùng với `MultinomialNB(alpha=1)` của scikit-learn. Làm trơn cho ra xác suất 61% thay vì 100%, hợp lý hơn nhiều.

## Vì sao cần làm trơn?

Nếu một từ chưa xuất hiện trong một lớp, xác suất đếm trực tiếp bằng 0 sẽ triệt tiêu tích của cả lớp. **Laplace smoothing** cho phép sự kiện chưa thấy vẫn có xác suất nhỏ. Thực hành tốt là so Naive Bayes với baseline, đánh giá theo precision và recall, hiệu chỉnh xác suất nếu ứng dụng cần diễn giải phần trăm.

Naive Bayes thường nhanh và phù hợp làm mốc cho văn bản. Nó có thể trả xác suất chưa hiệu chỉnh tốt, nhất là khi giả định độc lập sai; đừng tin xác suất chỉ vì nó được in ra dưới dạng phần trăm.

## Những chỗ dễ nhầm

- **Quên làm trơn,** nên một từ lạ làm xác suất cả lớp bằng 0.
- **Quên chuẩn hóa** khi cần xác suất thật; hai điểm chưa cộng lại bằng 1.
- **Tin phần trăm Naive Bayes tuyệt đối.**
- **Nhầm $P(w \mid k)$ với $P(k \mid w)$.**

## Tóm tắt

- Điểm của mỗi lớp $k$ là $P(k) \prod_j P(x_j \mid k)$ với $x_j$ là các đặc trưng, rồi chuẩn hóa.
- "Naive": các đặc trưng độc lập có điều kiện khi đã biết lớp.
- Laplace smoothing: $(c+1)/(N+V)$.
- Nhanh, đơn giản, nhưng xác suất có thể quá tự tin.

## Tự kiểm tra

1. Nếu một từ xuất hiện nhiều hơn trong thư rác, xác suất từ đó trong lớp rác thường lớn hay nhỏ hơn trong lớp thường?
2. "Naive" nói tới giả định nào?
3. Một lớp có $N = 10$ từ, từ vựng $V = 5$. Từ "abc" chưa xuất hiện trong lớp đó. Xác suất làm trơn Laplace là bao nhiêu?

**Đáp án.** (1) Lớn hơn. (2) Các đặc trưng độc lập có điều kiện khi đã biết lớp. (3) $(0 + 1)/(10 + 5) = 1/15 \approx 0{,}067$.

**Nguồn tham khảo:** [Bài 32 về Naive Bayes Classifier](https://machinelearningcoban.com/) và [tài liệu Naive Bayes của scikit-learn](https://scikit-learn.org/stable/modules/naive_bayes.html).
