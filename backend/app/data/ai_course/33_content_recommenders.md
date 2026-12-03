# Bài 23: Gợi ý dựa trên nội dung món đồ

**Mục tiêu:** Giải thích cách hồ sơ sở thích của người dùng so sánh với đặc trưng sản phẩm để gợi ý món mới.

## Ôn lại kiến thức cần có

- **Vector:** dãy số như $[3, 1, 0]$, mỗi số là mức độ của một đặc trưng (khoa học viễn tưởng, hài, tài liệu).
- **Tích vô hướng:** $a \cdot b = a_1 b_1 + a_2 b_2 + a_3 b_3$. Ví dụ $[3,1,0] \cdot [1,0,0] = 3$.
- **Độ dài vector:** $\|a\| = \sqrt{a_1^2 + a_2^2 + a_3^2}$. Ví dụ $\|[3,1,0]\| = \sqrt{10} \approx 3{,}162$.
- **Góc giữa hai vector:** hai vector cùng hướng thì góc 0°, vuông góc thì 90°. Cosine của góc là 1 khi cùng hướng và 0 khi vuông góc.
- **Căn bậc hai:** $\sqrt{2} \approx 1{,}414$; $1/\sqrt{2} \approx 0{,}707$.

## Gợi ý thứ giống với món bạn đã thích

Một hệ thống gợi ý phim có thể mô tả mỗi phim bằng các đặc trưng: thể loại, diễn viên, ngôn ngữ, thời lượng hoặc chủ đề. Nếu người dùng thường xem phim khoa học viễn tưởng, hồ sơ của họ có trọng số cao hơn cho đặc trưng đó.

Hệ thống so sánh hồ sơ người dùng với phim chưa xem bằng **cosine similarity**:

$$\cos(a, b) = \frac{a \cdot b}{\|a\|\,\|b\|}$$

Hai vector cùng hướng thì giống nhau nhiều hơn, dù độ dài khác nhau. Sau đó xếp các phim theo độ tương đồng và đề xuất vài phim đầu.

## Ví dụ 1: hồ sơ [3, 1, 0]

Hồ sơ sở thích là $[3, 1, 0]$ (khoa học viễn tưởng 3, hài 1, tài liệu 0). Phim X có $[1,0,0]$, phim Y có $[0,1,1]$.

| Phim | Tích vô hướng | Độ dài | Cosine |
| --- | --- | --- | --- |
| X $= [1,0,0]$ | 3 | 1 | $3/(\sqrt{10} \cdot 1) \approx 0{,}949$ |
| Y $= [0,1,1]$ | 1 | $\sqrt{2}$ | $1/(\sqrt{10}\sqrt{2}) \approx 0{,}224$ |

X chia sẻ hướng khoa học viễn tưởng với sở thích người dùng nên được ưu tiên. Con số này chỉ là minh họa cho cách so vector, chưa phải hệ thống thương mại hoàn chỉnh.

## Ví dụ 2: hồ sơ [1, 1, 0]

Hồ sơ là $[1,1,0]$, nghĩa là người dùng quan tâm hai chủ đề đầu. Ba bài viết có vector $X = [1,0,0]$, $Y = [0,1,1]$, $Z = [1,1,0]$.

| Bài | Tích vô hướng | Tích hai độ dài | Cosine |
| --- | --- | --- | --- |
| X | 1 | $\sqrt{2} \cdot 1$ | $0{,}707$ |
| Y | 1 | $\sqrt{2} \cdot \sqrt{2} = 2$ | $0{,}5$ |
| Z | 2 | $\sqrt{2} \cdot \sqrt{2} = 2$ | $1$ |

Hệ thống xếp Z, rồi X, rồi Y. Nếu Z là bài người dùng đã đọc, bộ lọc lịch sử có thể bỏ nó và hiển thị X tiếp theo.

## Cách tạo hồ sơ người dùng

Một cách đơn giản là cộng đặc trưng của những món đã thích, trừ bớt đặc trưng của món đã chấm thấp, rồi chuẩn hóa. Có thể đặt trọng số cao hơn cho hành động rõ ràng như lưu vào danh sách yêu thích so với việc chỉ mở trang vài giây.

Ví dụ: người dùng thích phim $[1,0,0]$ và phim $[1,1,0]$, không thích phim $[0,0,1]$. Hồ sơ $= [1,0,0] + [1,1,0] - [0,0,1] = [2, 1, -1]$.

## Điểm mạnh và giới hạn

- **Gợi ý được món mới:** chỉ cần có mô tả món, ngay cả khi chưa ai đánh giá món đó.
- **Dễ giải thích:** "vì bạn thích phim tài liệu về thiên nhiên".
- **Dễ bị hẹp sở thích:** nếu cứ lặp lại đặc trưng quen thuộc, người dùng ít gặp nội dung mới.
- **Phụ thuộc metadata:** mô tả nghèo hoặc sai làm kết quả nghèo hoặc sai theo.
- **Khó tìm gu tiềm ẩn:** người dùng có thể thích một món vì lý do mà metadata không ghi.

Nên đánh giá chất lượng đề xuất theo hành vi mục tiêu, độ đa dạng và phản hồi người dùng, chứ không chỉ theo độ tương đồng tính toán.

## Vì sao đôi khi gợi ý bị lặp?

Mô hình chỉ biết các đặc trưng đã đưa vào. Nếu mọi bài cùng tác giả được mã hóa gần giống nhau, danh sách có thể lặp tác giả; nếu đặc trưng thiếu, bài mới không có mô tả có thể không được gợi ý. Có thể thêm ràng buộc đa dạng, giới hạn số bài mỗi chủ đề và hỏi phản hồi người dùng.

Hệ nội dung xử lý được người dùng mới nếu họ chọn vài sở thích, nhưng khó phát hiện các sở thích tiềm ẩn mà họ chưa nói. Vì vậy hệ thống thực tế thường kết hợp nội dung với tương tác của cộng đồng và luôn cho người dùng quyền điều chỉnh gợi ý.

## Những chỗ dễ nhầm

- **Dùng tích vô hướng thô thay cho cosine.** Vector dài sẽ luôn thắng; cosine chia cho độ dài để so hướng.
- **Cosine bằng 0 nghĩa là ghét.** Nó chỉ nghĩa là không có đặc trưng chung.
- **Cho rằng metadata luôn đúng.**
- **Chỉ tối ưu độ giống,** dẫn đến gợi ý lặp lại.

## Tóm tắt

- Gợi ý theo nội dung so hồ sơ người dùng với vector đặc trưng của món bằng cosine.
- Ưu điểm: gợi ý được món mới và dễ giải thích.
- Nhược điểm: hẹp sở thích, phụ thuộc chất lượng mô tả.
- Nên đo cả đa dạng và phản hồi người dùng.

## Tự kiểm tra

1. Người dùng mới chưa có lượt xem nhưng phim đã có thể loại/diễn viên. Hệ thống nội dung có gợi ý được không?
2. Tính cosine giữa $[1,1,0]$ và $[0,1,0]$.
3. Vì sao dùng cosine thay vì tích vô hướng thô?

**Đáp án.** (1) Có thể, vì nó so metadata phim với hồ sơ người dùng (nếu có), không cần lượt đánh giá của nhiều người cho phim ấy. (2) Tích vô hướng là 1, độ dài là $\sqrt{2}$ và 1, nên cosine $= 1/\sqrt{2} \approx 0{,}707$. (3) Để so sánh hướng sở thích, không để vector dài thắng chỉ vì có nhiều đặc trưng.

**Nguồn tham khảo:** [Bài 23 về Content-based Recommendation Systems](https://machinelearningcoban.com/).
