# Bài 29: LDA tìm hướng tách các lớp

**Mục tiêu:** Phân biệt PCA với Linear Discriminant Analysis và hiểu LDA dùng nhãn để tìm hướng làm các lớp tách nhau.

## Ôn lại kiến thức cần có

- **PCA** (hai bài trước): tìm hướng có phương sai lớn nhất, không dùng nhãn.
- **Trung bình của từng lớp:** tâm của cụm điểm thuộc mỗi lớp.
- **Phương sai trong lớp:** độ phân tán của các điểm quanh tâm lớp của chúng.
- **Chiếu lên một hướng:** biến mỗi điểm hai chiều thành một số $x \cdot w$.
- **Phân loại có giám sát:** mỗi điểm có nhãn lớp khi huấn luyện.

## PCA nhìn độ trải rộng, LDA nhìn nhãn

Giả sử đo chiều dài và chiều rộng của hai loại hoa. PCA tìm hướng dữ liệu biến thiên nhiều nhất, bất kể mỗi điểm thuộc loại hoa nào. **Linear Discriminant Analysis (LDA)** dùng nhãn và tìm hướng mà tâm các lớp cách nhau tương đối xa trong khi điểm trong cùng lớp nằm gần nhau.

Hình dung một tờ giấy có hai cụm điểm kéo dài theo chiều ngang, nhưng tâm hai cụm lệch nhau theo chiều dọc. PCA có thể giữ chiều ngang vì tổng biến thiên lớn; LDA ưu tiên chiều dọc vì chiều đó phân biệt hai lớp tốt hơn.

## Ví dụ có chạy máy

Lớp A gồm bốn điểm $(0; 0{,}9), (2; 1{,}1), (4; 0{,}9), (6; 1{,}1)$. Lớp B gồm $(0; 2{,}9), (2; 3{,}1), (4; 2{,}9), (6; 3{,}1)$. Hai cụm trải dài theo chiều ngang $x$, và tâm của chúng lệch nhau theo chiều dọc $y$.

| Phương pháp | Hướng tìm được | Tâm lớp A sau chiếu | Tâm lớp B sau chiếu | Khoảng giá trị lớp A | Khoảng giá trị lớp B |
| --- | --- | --- | --- | --- | --- |
| PCA (PC1) | $(1{,}00;\ 0{,}03)$, gần trục $x$ | $-0{,}03$ | $0{,}03$ | từ $-3{,}03$ đến $2{,}98$ | từ $-2{,}98$ đến $3{,}03$ |
| LDA | $(-0{,}02;\ 1{,}00)$, gần trục $y$ | 0,94 | 2,94 | từ 0,82 đến 1,06 | từ 2,82 đến 3,06 |

- Với PCA, hai lớp chồng lên nhau hoàn toàn: không thể tách bằng ngưỡng trên PC1. Hướng này giữ 83% phương sai nhưng không giúp phân loại.
- Với LDA, hai lớp tách rõ: lớp A nằm quanh 0,94, lớp B quanh 2,94; ngưỡng khoảng 1,9 phân loại đúng cả 8 điểm.

Bài học: hướng có phương sai lớn nhất (PCA) và hướng phân biệt lớp tốt nhất (LDA) có thể khác hẳn nhau.

## Hai cách dùng cùng tên LDA

Trong tài liệu, Linear Discriminant Analysis có thể nói tới:

1. **Phép chiếu hoặc giảm chiều có giám sát:** tìm các trục tách nhãn.
2. **Bộ phân loại LDA:** mô hình xác suất với giả định thường dùng rằng mỗi lớp có phân phối Gaussian và các lớp dùng chung ma trận hiệp phương sai.

Đây là hai cách nhìn liên quan của cùng một phương pháp, nhưng không nên nhầm với **Latent Dirichlet Allocation**, cũng thường viết LDA nhưng là mô hình chủ đề văn bản.

Với $C$ lớp, phép chiếu LDA có tối đa $C - 1$ hướng phân biệt. Ví dụ hai loại hoa chỉ cho một hướng phân biệt hữu ích, dù dữ liệu ban đầu có nhiều cột. Ba loại hoa cho tối đa hai hướng.

## So sánh PCA và LDA

| | PCA | LDA |
| --- | --- | --- |
| Dùng nhãn? | Không | Có |
| Mục tiêu | Giữ phương sai lớn nhất | Tách các lớp: tâm xa nhau, trong lớp gọn |
| Số hướng tối đa | Bằng số cột | $C - 1$ với $C$ lớp |
| Loại | Không giám sát | Có giám sát |

## Khi nào thử LDA?

Thử khi có nhãn, cần phân loại tuyến tính hoặc muốn chiếu dữ liệu để nhìn rõ khác biệt giữa các lớp. Kiểm tra giả định và validation; nếu các lớp có phân bố phức tạp hoặc ma trận hiệp phương sai khác nhau mạnh, hiệu quả có thể giảm.

## Quy trình áp dụng

Tách train/validation/test trước. Ước lượng các trung bình lớp và ma trận phân tán từ train; biến đổi tập còn lại bằng cùng phép chiếu. Sau đó đánh giá bộ phân loại phía sau. Không dùng nhãn của validation hay test để tìm hướng LDA, vì như vậy mô hình đã nhìn thấy câu trả lời.

## Những chỗ dễ nhầm

- **Nhầm LDA với Latent Dirichlet Allocation.**
- **Cho rằng PCA tách lớp tốt vì giữ phương sai.**
- **Quên giới hạn $C - 1$ hướng.**
- **Dùng nhãn của test để fit LDA.**

## Tóm tắt

- PCA không dùng nhãn, giữ phương sai; LDA dùng nhãn, tách lớp.
- Ví dụ trên: PCA chồng hai lớp, LDA tách chúng.
- Với $C$ lớp, LDA cho tối đa $C - 1$ hướng.
- Fit LDA chỉ trên train.

## Tự kiểm tra

1. PCA dùng hay không dùng nhãn?
2. LDA hướng tới điều gì?
3. Dữ liệu có 4 lớp. LDA có tối đa bao nhiêu hướng phân biệt?

**Đáp án.** (1) Không dùng nhãn. (2) Tách các lớp đã biết khỏi nhau tốt hơn. (3) $4 - 1 = 3$ hướng. LDA trong bài này không phải Latent Dirichlet Allocation.

**Nguồn tham khảo:** [Bài 29 về Linear Discriminant Analysis](https://machinelearningcoban.com/) và [tài liệu Linear Discriminant Analysis của scikit-learn](https://scikit-learn.org/stable/modules/lda_qda.html).
