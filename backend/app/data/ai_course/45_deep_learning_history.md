# Bài 35: Các cột mốc dẫn tới Deep Learning

**Mục tiêu:** Nhìn được mạch phát triển từ nơ-ron nhân tạo tới mạng nhiều lớp và hiểu vì sao dữ liệu, thuật toán lẫn năng lực tính toán đều quan trọng.

## Ôn lại kiến thức cần có

- **Tổng có trọng số:** $z = w_1 x_1 + w_2 x_2 + b$, ví dụ $0{,}5 \cdot 2 + 1 = 2$.
- **Hàm kích hoạt:** hàm áp lên $z$ để tạo đầu ra. **ReLU** là $\max(0, z)$: giữ số dương, đưa số âm về 0.
- **Đạo hàm và quy tắc chuỗi** (Toán 11–12): với $y = f(g(x))$ thì $y' = f'(g) \cdot g'(x)$.
- **Gradient Descent:** $w \leftarrow w - \eta \cdot \dfrac{\partial L}{\partial w}$ với $\eta$ là tốc độ học.
- **Perceptron và biên tuyến tính** (các bài trước): một đường thẳng chia hai lớp.

## Không có một bước thần kỳ duy nhất

Deep Learning không xuất hiện chỉ vì một nhà nghiên cứu tạo ra một thuật toán rồi mọi việc thay đổi ngay. Đây là kết quả của nhiều ý tưởng tích lũy: biểu diễn dữ liệu bằng các nơ-ron tính toán, nối chúng thành nhiều lớp, tìm cách cập nhật trọng số hiệu quả, rồi áp dụng khi dữ liệu và máy tính đủ khả năng.

## Một mạch ý tưởng dễ nhớ

1. **Nơ-ron và perceptron:** mô hình đơn giản kết hợp đầu vào bằng trọng số để tạo quyết định. Perceptron giúp minh họa cách học ranh giới nhưng chỉ giải được các bài tách tuyến tính.
2. **Mạng nhiều lớp:** thêm lớp ẩn và hàm phi tuyến để biểu diễn quan hệ phức tạp hơn. Cần cách tính tác động của lỗi từ đầu ra quay về các trọng số phía trước.
3. **Backpropagation:** truyền gradient ngược qua các lớp để cập nhật nhiều tầng bằng Gradient Descent.
4. **Dữ liệu và phần cứng:** dữ liệu số hóa lớn, GPU và thư viện dễ dùng giúp huấn luyện mạng sâu thực tế hơn.
5. **Mạng chuyên cho cấu trúc dữ liệu:** CNN tận dụng cấu trúc lân cận của ảnh; các kiến trúc khác khai thác chuỗi, âm thanh hoặc quan hệ giữa phần tử.

Đây là bản đồ ý tưởng, không phải danh sách đầy đủ mọi phát minh hay mốc thời gian. Nhiều nhánh nghiên cứu phát triển song song, từng có giai đoạn ít được chú ý rồi quay lại khi điều kiện thay đổi.

## Ví dụ 1: vì sao một nơ-ron không đủ, hai lớp thì đủ (bài XOR)

Bài toán XOR có bốn điểm: $(0,0) \to 0$, $(0,1) \to 1$, $(1,0) \to 1$, $(1,1) \to 0$. Hai điểm lớp 1 nằm chéo nhau nên một đường thẳng (một perceptron) không tách được.

Thêm một lớp ẩn gồm hai nơ-ron ReLU:

$$h_1 = \max(0,\ x_1 + x_2), \qquad h_2 = \max(0,\ x_1 + x_2 - 1), \qquad y = h_1 - 2 h_2$$

| $(x_1, x_2)$ | $h_1$ | $h_2$ | $y = h_1 - 2h_2$ |
| --- | --- | --- | --- |
| $(0, 0)$ | 0 | 0 | 0 |
| $(0, 1)$ | 1 | 0 | 1 |
| $(1, 0)$ | 1 | 0 | 1 |
| $(1, 1)$ | 2 | 1 | 0 |

Mạng hai lớp cho đúng cả bốn đáp án. Điểm mấu chốt: lớp ẩn có hàm phi tuyến (ReLU) biến dữ liệu thành dạng dễ tách hơn. Nếu bỏ ReLU, mọi lớp chỉ là phép tuyến tính nối tiếp và cả mạng vẫn chỉ là một phép tuyến tính.

## Ví dụ 2: backpropagation bằng một số cụ thể

Mạng nhỏ nhất: $h = \text{ReLU}(w_1 x)$, $\hat{y} = w_2 h$, hàm mất mát $L = (\hat{y} - t)^2$. Cho $x = 2$, $w_1 = 0{,}5$, $w_2 = 3$, đích $t = 4$.

**Lượt xuôi:** $w_1 x = 1$, $h = 1$, $\hat{y} = 3 \times 1 = 3$, $L = (3 - 4)^2 = 1$.

**Lượt ngược (quy tắc chuỗi):**

- $\dfrac{\partial L}{\partial \hat{y}} = 2(\hat{y} - t) = -2$.
- $\dfrac{\partial L}{\partial w_2} = \dfrac{\partial L}{\partial \hat{y}} \cdot h = -2 \times 1 = -2$.
- $\dfrac{\partial L}{\partial w_1} = \dfrac{\partial L}{\partial \hat{y}} \cdot w_2 \cdot x = -2 \times 3 \times 2 = -12$ (ReLU đang dương nên đạo hàm của nó bằng 1).

**Cập nhật** với $\eta = 0{,}01$: $w_2 = 3 - 0{,}01 \times (-2) = 3{,}02$; $w_1 = 0{,}5 - 0{,}01 \times (-12) = 0{,}62$.

**Kiểm tra lại:** $h = \text{ReLU}(0{,}62 \times 2) = 1{,}24$, $\hat{y} = 3{,}02 \times 1{,}24 = 3{,}7448$, $L = (3{,}7448 - 4)^2 \approx 0{,}065$. Mất mát giảm từ 1 xuống 0,065. Nếu chọn $\eta = 0{,}1$ thì bước quá lớn ($\hat{y}$ vọt tới 10,88, mất mát tăng vọt) nên tốc độ học vẫn phải chọn cẩn thận.

Backpropagation chính là việc áp dụng quy tắc chuỗi như trên một cách có hệ thống cho mọi trọng số ở mọi tầng.

## "Sâu" nghĩa là gì?

"Sâu" thường nói tới nhiều tầng biến đổi nối tiếp. Lớp đầu có thể học mẫu đơn giản; lớp sau kết hợp thành mẫu lớn hơn. Với ảnh, các lớp sớm có thể phản ứng với cạnh; lớp sau kết hợp cạnh thành hình dạng, rồi thành bộ phận. Đây là hình dung khái quát, không có nghĩa mọi nơ-ron có một nhãn người đọc được.

Deep Learning vẫn cần dữ liệu đại diện, cách đo lỗi hợp lý, kiểm tra trên dữ liệu mới và người chịu trách nhiệm về việc sử dụng. Nhiều tầng không tự đảm bảo hiểu, đúng hoặc công bằng.

## Đánh giá tiến bộ bằng khả năng giải quyết bài toán

Một mạng nhiều tầng có thể học đặc trưng hữu ích, nhưng cũng cần nhãn đáng tin, chi phí tính toán, dữ liệu đại diện và đánh giá độc lập. Trước khi chọn deep learning, hãy so với mô hình đơn giản: nếu mô hình nhỏ đã đủ chính xác, dễ giải thích và rẻ vận hành, mạng lớn chưa chắc là lựa chọn tốt hơn.

## Những chỗ dễ nhầm

- **Nghĩ "sâu" luôn tốt hơn.** Cần dữ liệu, bài toán và đánh giá phù hợp.
- **Quên hàm phi tuyến.** Nhiều lớp tuyến tính nối nhau chỉ bằng một lớp tuyến tính.
- **Nghĩ lịch sử chỉ có một người hay một phát minh.**
- **Chọn $\eta$ quá lớn** khi cập nhật trọng số.

## Tóm tắt

- Deep Learning là kết quả của nhiều ý tưởng: nơ-ron, nhiều lớp, backpropagation, dữ liệu và phần cứng.
- Lớp ẩn phi tuyến cho phép giải bài XOR mà một perceptron không giải được.
- Backpropagation dùng quy tắc chuỗi để tính gradient cho mọi trọng số.
- So với mô hình đơn giản trước khi chọn mạng lớn.

## Tự kiểm tra

1. Vì sao backpropagation quan trọng với mạng nhiều lớp?
2. Chỉ cần mạng sâu là chắc chắn mô hình tốt hơn không?
3. Trong ví dụ XOR ở trên, nếu bỏ ReLU (đặt $h_1 = x_1 + x_2$ và $h_2 = x_1 + x_2 - 1$) thì $y$ tính theo $x_1, x_2$ thế nào? Tính $y$ tại $(0,0)$ và $(1,1)$.

**Đáp án.** (1) Nó giúp tính gradient cho các trọng số ở nhiều tầng để cập nhật mạng. (2) Không; cần dữ liệu, bài toán và đánh giá phù hợp. (3) $y = (x_1 + x_2) - 2(x_1 + x_2 - 1) = 2 - (x_1 + x_2)$. Tại $(0,0)$ được $y = 2$ và tại $(1,1)$ được $y = 0$. Đây chỉ là một hàm tuyến tính của $x_1 + x_2$ nên không thể cho đúng bảng XOR (cần $y = 0$ tại $(0,0)$); chính ReLU đã làm nên khác biệt.

**Nguồn tham khảo:** [Bài 35 về lịch sử Deep Learning](https://machinelearningcoban.com/).
