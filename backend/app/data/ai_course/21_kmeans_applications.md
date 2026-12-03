# Bài 5: K-means dùng để làm gì với ảnh?

**Mục tiêu:** Nêu được cách biến ảnh thành điểm dữ liệu và hiểu ba ứng dụng minh họa của K-means: gom ảnh, chia vùng và nén màu.

## Ôn lại kiến thức cần có

- **K-means** (bài trước): chọn $k$ tâm, gán mỗi điểm về tâm gần nhất, rồi đặt lại mỗi tâm bằng trung bình của cụm, lặp lại cho tới khi ổn định.
- **Pixel và ảnh số.** Ảnh được chia thành lưới các điểm ảnh (pixel). Ảnh xám: mỗi pixel là một số từ 0 (đen) đến 255 (trắng). Ảnh màu: mỗi pixel có ba số đỏ, lục, lam (RGB), mỗi số từ 0 đến 255.
- **Vector** là một dãy số. Ảnh xám $28 \times 28$ có thể trải phẳng thành vector có $28 \times 28 = 784$ số.
- **Bit và dung lượng.** 1 byte là 8 bit. $n$ bit biểu diễn được $2^n$ giá trị khác nhau: 4 bit cho 16 giá trị, 3 bit cho 8 giá trị.

## Một bức ảnh cũng có thể biến thành hàng số

Ảnh xám $28 \times 28$ pixel có 784 giá trị. Ta có thể xếp các hàng pixel nối tiếp nhau để biến ảnh thành một vector 784 chiều. Khi làm vậy, K-means không "nhìn" chữ số như con người; nó chỉ so sánh các vector số theo khoảng cách.

Với ảnh màu, mỗi pixel có ba giá trị đỏ, lục, lam. Ảnh $100 \times 100$ khi đó được biểu diễn bằng 30.000 số nếu trải phẳng toàn bộ pixel. Cách đơn giản này làm mất thông tin pixel nào đứng cạnh pixel nào; nó chỉ hữu ích như một ví dụ nhập môn.

## Ba ứng dụng để hình dung

### 1. Gom các ảnh chữ số gần nhau

Nếu bỏ nhãn 0–9, K-means vẫn có thể chia các vector ảnh thành $k$ nhóm. Ta có thể xem vài ảnh trong từng nhóm để hiểu chúng giống nhau ở nét nào. Một cụm không nhất thiết tương ứng đúng một chữ số: hai kiểu viết số 7 có thể khác nhau, còn một số 1 viết nghiêng có thể gần cụm khác.

### 2. Tách vùng trong ảnh

Mỗi pixel có thể được mô tả bằng màu của nó, đôi khi thêm vị trí $(x, y)$. K-means gom các pixel gần nhau rồi tô cùng màu, tạo vùng thô trong ảnh. Nếu chỉ dùng màu, hai vùng xa nhau nhưng cùng màu có thể bị gộp; thêm vị trí giúp giữ cấu trúc không gian tốt hơn.

### 3. Nén số màu

Muốn giảm số màu của ảnh, chọn $k$ màu đại diện. Mỗi pixel được thay bằng màu tâm cụm gần nhất. Nếu $k = 16$, ảnh chỉ còn dùng tối đa 16 màu đại diện. Đổi lại, màu gốc bị xấp xỉ; viền có thể thô hơn và sắc chuyển mượt có thể xuất hiện vệt.

**Tiết kiệm được bao nhiêu?** Ảnh $100 \times 100$ có 10.000 pixel. Mỗi pixel màu thường tốn 24 bit (3 byte), nên cả ảnh khoảng $10\,000 \times 3 = 30\,000$ byte. Sau khi nén còn $k = 16$ màu, mỗi pixel chỉ cần **chỉ số** của màu đại diện, mà 16 giá trị cần $\log_2 16 = 4$ bit. Dung lượng khoảng $10\,000 \times 4 / 8 = 5\,000$ byte cộng bảng 16 màu ($16 \times 3 = 48$ byte), tức khoảng 5.048 byte, nhỏ hơn gần **6 lần**. Với $k = 8$ chỉ cần 3 bit mỗi pixel, còn khoảng 3.774 byte.

## Không nhầm cụm với nhãn đúng

K-means không biết "đây là số 4" hoặc "đây là cái cây". Nếu sau này có nhãn thật, ta có thể dùng nhãn đó để **đánh giá** cụm, nhưng không được đưa đáp án test vào lúc tạo cụm rồi tuyên bố thuật toán tự tìm được chúng.

Một quy trình thử nghiệm gọn là: xác định mục tiêu, chọn biểu diễn ảnh, cân nhắc chuẩn hóa pixel, thử vài $k$, xem hình ảnh sau gom nhóm và so độ méo sau nén. Luôn lưu ảnh gốc để đối chiếu chất lượng.

## Làm thử: giảm ảnh còn hai màu đại diện

Để dễ tính, coi sáu pixel xám là sáu số: `0, 5, 10, 240, 245, 250`. Chọn $k = 2$ và đặt tâm ban đầu $c_1 = 0$, $c_2 = 240$.

1. Gán mỗi pixel cho tâm gần nhất. `0, 5, 10` gần 0 hơn; `240, 245, 250` gần 240 hơn.
2. Tính tâm mới: $(0 + 5 + 10)/3 = 5$ và $(240 + 245 + 250)/3 = 245$.
3. Gán lại theo hai tâm 5 và 245. Nhóm không đổi nên dừng.

Khi lưu ảnh, thay ba giá trị đầu bằng 5 và ba giá trị sau bằng 245. Sáu sắc xám ban đầu được mã hóa bằng hai màu đại diện. Ảnh này gần như không mất gì vì hai cụm vốn tách xa; ảnh có chuyển màu mượt có thể mất nhiều chi tiết hơn.

Với ảnh chữ số, mỗi pixel có thể thành một cột của vector. Sau khi chạy K-means, xem các ảnh trong từng cụm bằng mắt. Nếu một cụm chứa nhiều kiểu số khác nhau, thuật toán vẫn chưa "sai phép tính"; có thể biểu diễn pixel thô chưa đủ tốt hoặc $k$ chưa phù hợp.

## Những chỗ dễ nhầm

- **Tưởng cụm là nhãn.** Cụm chỉ là nhóm gần nhau; con người mới đặt tên.
- **Trải phẳng ảnh mất vị trí pixel** nên chỉ là ví dụ nhập môn.
- **Nén càng nhiều màu càng giống gốc** nhưng càng tốn dung lượng; phải cân bằng.
- **Dùng nhãn test để tạo cụm** rồi tuyên bố thuật toán tự tìm ra.

## Tóm tắt

- Ảnh có thể trải thành vector để đưa vào K-means.
- Ba ứng dụng: gom ảnh, tách vùng theo màu và vị trí, nén số màu.
- Nén còn $k$ màu: mỗi pixel chỉ lưu chỉ số $\log_2 k$ bit cộng bảng màu nhỏ.
- Cụm không có tên; nhãn thật chỉ dùng để đánh giá sau.

## Tự kiểm tra

1. Muốn nén màu xuống tối đa 8 màu đại diện, đặt $k$ bằng bao nhiêu?
2. Sau gom nhóm, cụm 0 chủ yếu chứa ảnh số 3, cụm 1 chủ yếu chứa ảnh số 8. K-means có tự biết tên các số không?
3. Với $k = 4$, mỗi pixel cần bao nhiêu bit để lưu chỉ số màu?

**Đáp án.** (1) $k = 8$. (2) Không; con người mới diễn giải cụm sau khi xem ví dụ. (3) 2 bit, vì $\log_2 4 = 2$ (hai bit biểu diễn được 4 giá trị). Trong nén ảnh với $k = 4$, thuật toán chỉ giữ tối đa bốn màu đại diện.

**Nguồn tham khảo:** [Bài 5 về ứng dụng K-means](https://machinelearningcoban.com/).
