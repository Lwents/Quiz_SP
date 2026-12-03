# Sau các bài thực hành: bản đồ phần còn lại của môn AI

**Mục tiêu:** Nhìn thấy các chủ đề tiếp theo trong khóa tham khảo OLM và biết chúng liên hệ với những bài đã học như thế nào.

## Ôn lại kiến thức cần có

Bài này là bản đồ nên chỉ cần nhớ lại những gì bạn đã học:

- **Học có giám sát**: có ví dụ kèm đáp án (nhãn), mô hình học từ đó. Hồi quy đoán một con số, phân loại đoán một nhóm.
- **Gradient Descent**: cách sửa trọng số từng bước nhỏ để sai số giảm.
- **Perceptron và Logistic Regression**: hai cách phân loại bằng một đường thẳng; Logistic cho thêm xác suất.
- **Train và test**: huấn luyện trên một phần, kiểm tra trên phần chưa thấy.
- **Đồ thị**: các điểm (nút) nối với nhau bằng đường (cạnh), dùng để mô tả bản đồ, mạng lưới.

## Mình đang ở đâu?

Đến đây bạn đã biết một nhánh của AI là **học máy có giám sát**. Khóa Trí tuệ nhân tạo trên OLM còn giới thiệu các nhánh dưới đây. Đây là **lộ trình đọc thêm**, chưa phải yêu cầu nộp bài mà thầy thông báo trong nhóm đến thời điểm biên soạn.

## 1. Tìm kiếm lời giải

Giả sử đi từ phòng A đến phòng B trong một tòa nhà. Mỗi phòng là một **trạng thái**, mỗi lối đi là một **cạnh**.

- **BFS** khám phá các phòng gần trước, phù hợp khi cần đường ít bước nhất và mỗi bước có cùng chi phí.
- **DFS** đi sâu theo một nhánh trước rồi quay lại, thường tốn ít bộ nhớ hơn nhưng không đảm bảo đường ít bước nhất.
- **A\*** dùng thêm một ước lượng khoảng cách còn lại (heuristic) để ưu tiên hướng hứa hẹn.

Bài toán và điều kiện của nó quyết định thuật toán nào phù hợp. Chương tìm kiếm có bốn bài riêng: BFS/DFS, heuristic và A*, tìm nước đi trong trò chơi, và bài toán ràng buộc.

## 2. Phân cụm khi không có nhãn

Nếu có bảng khách hàng nhưng **không có cột "nhóm"**, không thể dùng trực tiếp PLA để học nhãn. **K-means** thử chia các điểm thành $k$ nhóm dựa trên độ gần. Chọn $k$, đổi thang đo các cột và xem nhóm có ý nghĩa hay không là việc của người phân tích; số nhóm không tự là "đáp án đúng". Bài K-means trong chương học máy mở rộng sẽ tính từng vòng trên một bảng nhỏ.

## 3. Nhiều hơn hai nhãn

Logistic Regression nhị phân xử lý hai nhãn. Khi cần nhận dạng ba hoặc nhiều loại, **Softmax** chuyển một vector điểm thành các xác suất cộng lại bằng 1. Điểm số, nhãn và hàm mất mát đều mở rộng theo số lớp. Bài Softmax sẽ tính một ví dụ cụ thể và so sánh với bài toán nhiều nhãn.

## 4. Mạng nhiều lớp

Một đường thẳng không tách được mọi bộ dữ liệu. **Multi-layer Perceptron (MLP)** nối nhiều lớp tính toán và hàm phi tuyến để học ranh giới phức tạp hơn. Đổi lại cần chú ý thang đo, số tham số và việc mô hình học thuộc dữ liệu train. Bài MLP nối kiến thức này với Gradient Descent đã học.

## Cách chọn bài tiếp theo

| Nếu bạn muốn... | Bắt đầu từ... |
| --- | --- |
| Tìm đường hoặc giải câu đố trạng thái | BFS, DFS, A* |
| Gom mẫu khi không có nhãn | K-means |
| Phân loại nhiều nhãn | Softmax |
| Học ranh giới phi tuyến | MLP |

## Những chỗ dễ nhầm

- **Tưởng AI chỉ là học máy.** Tìm kiếm và bài toán ràng buộc cũng là AI, và không cần dữ liệu có nhãn.
- **Coi số nhóm của K-means là "đáp án".** Số nhóm do người phân tích chọn và kiểm tra.
- **Bỏ qua nền tảng.** Softmax và MLP dựa trên hồi quy, Gradient Descent và Logistic đã học.

## Tóm tắt

- Có bốn hướng tiếp theo: tìm kiếm, phân cụm, nhiều nhãn (Softmax), mạng nhiều lớp (MLP).
- Phân cụm làm việc khi không có nhãn; Softmax mở rộng Logistic cho nhiều nhãn; MLP mở rộng cho ranh giới không thẳng.
- Nên đọc phần học máy theo thứ tự: hồi quy, Gradient Descent, Perceptron, Logistic, rồi mới tới Softmax và MLP.

## Tự kiểm tra

1. Bạn có bảng 1000 khách hàng nhưng không có cột nhóm. Nên bắt đầu từ chủ đề nào?
2. Cần nhận dạng chữ số viết tay từ 0 đến 9 (10 nhãn). Mô hình nào mở rộng Logistic Regression cho trường hợp này?
3. Vì sao một đường thẳng không đủ cho mọi bộ dữ liệu?

**Đáp án.** (1) K-means (phân cụm), vì không có nhãn. (2) Softmax, vì nó cho xác suất của từng nhãn trong số nhiều nhãn và các xác suất cộng lại bằng 1. (3) Vì có những bộ dữ liệu mà hai nhóm đan xen nhau, không có đường thẳng nào tách được; khi đó cần ranh giới phi tuyến như MLP.

**Lộ trình nguồn:** [Khóa Trí tuệ nhân tạo trên OLM](https://olm.vn/bg/tri-tue-nhan-tao). Hãy đọc phần học máy theo thứ tự hồi quy → Gradient Descent → Perceptron → Logistic, rồi mới sang Softmax và MLP. Nếu muốn đi xa hơn, trang [Machine Learning cơ bản](https://machinelearningcoban.com/) có chuỗi 37 bài từ nhập môn tới CNN. Các chương 9–15 trong khóa học này bổ sung những chủ đề của chuỗi đó còn thiếu; một số nội dung nâng cao được giải thích trực quan, không yêu cầu bạn tự suy ra từ công thức.
