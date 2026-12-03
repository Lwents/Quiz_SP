# Tìm đường: Dijkstra, Bellman–Ford và BGP

**Mục tiêu:** Tự cập nhật được nhãn từng bước của thuật toán Dijkstra, hiểu khác biệt giữa thông tin toàn mạng và thông tin từ hàng xóm, và biết BGP giải quyết lớp bài toán nào.

## Ôn lại kiến thức cần có

- **Đồ thị có trọng số:** các điểm (nút) nối với nhau bằng đường (cạnh), mỗi cạnh có một con số gọi là **trọng số**. Trong mạng, trọng số có thể là độ trễ, chi phí, hoặc số hop.
- **Độ dài đường đi** là tổng trọng số các cạnh trên đường. Ví dụ đường qua các cạnh có trọng số 2, 3, 2 dài $2 + 3 + 2 = 7$.
- **Đường ngắn nhất** là đường có tổng trọng số nhỏ nhất giữa hai nút, không nhất thiết là đường đi qua ít cạnh nhất.
- **Số vô cùng** $\infty$ dùng để nói "chưa biết đường tới", và mọi số thực đều nhỏ hơn nó.
- **Định tuyến** là chọn các chặng mà gói tin đi qua để tới đích. Bài *Kết nối ba router và học đường đi với RIP* đã dùng một giao thức định tuyến.

"Đường tốt nhất" chỉ có nghĩa khi ta đã chọn rõ tiêu chí và biết trọng số của từng liên kết.

## Dijkstra: nhìn bản đồ rồi chốt nhãn nhỏ nhất

Thuật toán Dijkstra dùng cho đồ thị có trọng số **không âm**. Ý tưởng:

1. Bắt đầu ở nút xuất phát S với khoảng cách 0. Các nút khác có **nhãn tạm** là $\infty$.
2. Mỗi vòng, chọn nút **chưa chốt** có nhãn nhỏ nhất rồi **chốt** nó (nhãn đó là khoảng cách ngắn nhất tới nút ấy).
3. Từ nút vừa chốt, thử **cải thiện** nhãn của các hàng xóm: nếu đi qua nút này ngắn hơn nhãn hiện có thì đổi nhãn.
4. Lặp lại cho tới khi mọi nút được chốt.

Nhãn viết dạng **(khoảng cách, nút đi trước)**. Ví dụ nhãn (5, A) nghĩa là chi phí tốt nhất hiện biết là 5, và đi qua A trước khi tới đây.

### Ví dụ nhỏ

Cho S–A = 2, S–B = 7, A–B = 3. Ban đầu A có nhãn 2, B có nhãn 7. Chốt A trước, rồi thử đi S → A → B: chi phí $2 + 3 = 5$ nhỏ hơn 7, nên đổi nhãn B thành **(5, A)**.

### Ví dụ đầy đủ

Đồ thị có năm nút S, A, B, C, D với các cạnh: S–A = 2, S–B = 7, A–B = 3, A–C = 8, B–C = 2, B–D = 6, C–D = 1. Tìm đường ngắn nhất từ S tới mọi nút.

| Vòng | Nút được chốt | Nhãn A | Nhãn B | Nhãn C | Nhãn D |
| --- | --- | --- | --- | --- | --- |
| Đầu | S (0) | (2, S) | (7, S) | $\infty$ | $\infty$ |
| 1 | A (2) | chốt | (5, A) vì $2 + 3 < 7$ | (10, A) | $\infty$ |
| 2 | B (5) | chốt | chốt | (7, B) vì $5 + 2 < 10$ | (11, B) |
| 3 | C (7) | chốt | chốt | chốt | (8, C) vì $7 + 1 < 11$ |
| 4 | D (8) | chốt | chốt | chốt | chốt |

Đường ngắn nhất từ S tới D dài 8: lần ngược theo nút đi trước, D ← C ← B ← A ← S, tức đường **S → A → B → C → D** với tổng $2 + 3 + 2 + 1 = 8$. Để làm bài kiểu này, hãy viết lại bảng nhãn sau **từng vòng**, đừng đoán theo hình.

## Bellman–Ford và Distance Vector

Trong cách nhìn **Distance Vector** (vector khoảng cách), mỗi nút không có bản đồ đầy đủ. Nó chỉ **học ước lượng từ các hàng xóm**. Nếu đi tới đích D qua hàng xóm N, thì:

**chi phí mới = chi phí tới N + chi phí N báo tới D**

Ví dụ nút X có hai hàng xóm. Qua N1 (cách X 2) và N1 báo đi tới D mất 6, tổng là $2 + 6 = 8$. Qua N2 (cách X 5) và N2 báo đi tới D mất 2, tổng là $5 + 2 = 7$. X chọn đường qua N2 vì 7 nhỏ hơn 8.

Thông tin lan dần từ nút này sang nút kia, nên nút không cần biết bản đồ đầy đủ ngay lập tức. Bellman–Ford còn có thể xử lý cạnh có trọng số âm trong bài toán đồ thị, miễn là không có chu trình âm liên quan.

## Hai cách tiếp cận

| Cách tiếp cận | Nút cần biết gì? | Ví dụ trong slide |
| --- | --- | --- |
| Link State | Thông tin liên kết toàn mạng để dựng bản đồ rồi tự tính đường | Dijkstra, OSPF |
| Distance Vector | Ước lượng báo từ các nút hàng xóm | Bellman–Ford, RIP |

## BGP: định tuyến giữa các miền quản trị

Slide còn nhắc **BGP** để định tuyến giữa các **hệ tự trị** (*Autonomous System*, AS). Đây là cấp khác với việc tìm đường trong một mạng nhỏ. BGP trao đổi thông tin tuyến giữa những miền quản trị lớn (ví dụ giữa các nhà cung cấp Internet), còn bên trong một AS có thể dùng giao thức nội bộ như OSPF.

## Những chỗ dễ nhầm

- **Dijkstra không dùng được với cạnh âm.** Nó giả định chốt một nhãn nhỏ nhất rồi thì không còn cải thiện được nữa.
- **Ít cạnh không có nghĩa là ngắn nhất.** Cần xét tổng trọng số.
- **Link State khác Distance Vector.** Link State biết cả bản đồ, Distance Vector chỉ biết ước lượng từ hàng xóm.
- **BGP không thay thế OSPF hay RIP.** Chúng làm việc ở hai cấp khác nhau.

## Tóm tắt

- Dijkstra: chốt nút có nhãn nhỏ nhất, rồi cải thiện nhãn các hàng xóm; chỉ dùng với trọng số không âm.
- Distance Vector: chi phí mới = chi phí tới hàng xóm + chi phí hàng xóm báo.
- OSPF là Link State, RIP là Distance Vector; BGP định tuyến giữa các AS.

## Tự kiểm tra

1. Với S–A = 4, S–B = 10, A–B = 3, nhãn của B sau khi chốt A là bao nhiêu?
2. Trong ví dụ đầy đủ ở trên, nếu cạnh B–C đổi từ 2 thành 9 thì nhãn cuối của C là gì?
3. Nút X có hai hàng xóm: qua N1 (cách 3) và N1 báo tới D mất 5; qua N2 (cách 1) và N2 báo tới D mất 8. X chọn hàng xóm nào?

**Đáp án.** (1) **(7, A)** vì $4 + 3 = 7 < 10$. (2) Qua B tới C mất $5 + 9 = 14$, còn qua A tới C là $2 + 8 = 10$ nên nhãn cuối của C là **(10, A)**. (3) Qua N1: $3 + 5 = 8$. Qua N2: $1 + 8 = 9$. X chọn N1 vì 8 nhỏ hơn 9.

*Đọc slide K74 số 5, trang 25–48.*
