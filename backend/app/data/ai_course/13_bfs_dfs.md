# BFS và DFS: tìm đường từng bước

**Mục tiêu:** Mô phỏng được hàng đợi của BFS và ngăn xếp của DFS, rồi chọn thuật toán phù hợp với loại đường đi cần tìm.

## Ôn lại kiến thức cần có

- **Đồ thị:** một tập các **nút** (chấm) nối với nhau bằng các **cạnh** (đoạn nối). Cạnh có thể có hướng (một chiều) hoặc không có hướng (hai chiều). Bản đồ đường phố, mạng xã hội, sơ đồ phòng trong tòa nhà đều là đồ thị.
- **Hàng đợi (queue) kiểu FIFO** (First In, First Out, vào trước ra trước): như người xếp hàng mua vé, ai đến trước được phục vụ trước.
- **Ngăn xếp (stack) kiểu LIFO** (Last In, First Out, vào sau ra trước): như chồng đĩa, đặt đĩa lên trên cùng và lấy đĩa ở trên cùng.
- **Danh sách và từ điển trong Python:** `[]` là danh sách, `{}` là từ điển ghi "khóa → giá trị".
- **Số bước** của một đường đi là số cạnh trên đường đó.

## AI có thể giải bài toán mà chưa cần học từ dữ liệu

Trong các bài hồi quy và phân loại, ta đưa ví dụ có đáp án để mô hình học quy luật. **Tìm kiếm** giải một kiểu bài khác: ta mô tả các trạng thái có thể có và những bước được phép đi, rồi thuật toán tự khám phá đường tới mục tiêu.

Hãy tưởng tượng bạn đang tìm đường trong một tòa nhà:

- **Trạng thái** là vị trí hiện tại, chẳng hạn phòng A.
- **Hành động** là đi qua một cửa sang phòng kế bên.
- **Trạng thái kế tiếp** là căn phòng sau khi đi.
- **Mục tiêu** là căn phòng cần tới.
- **Chi phí đường đi** có thể là số bước, thời gian hoặc quãng đường.

Nếu vẽ mỗi phòng thành một chấm và mỗi lối đi thành một đoạn nối, ta có **đồ thị**. Tìm kiếm là cách lần lượt xem các chấm nào cần khảo sát.

## Ví dụ chung để so sánh

Giả sử các lối đi một chiều được xếp theo thứ tự chữ cái như sau:

```text
S → A, B
A → C, D
B → E
C → G
D → —
E → G
G → —
```

Ta bắt đầu ở `S` và muốn tới `G`. Mỗi lối đi tính một bước. Thứ tự hàng xóm cố định giúp hai người làm bài có thể đối chiếu cùng kết quả.

## BFS: kiểm tra các vị trí gần trước

**Breadth-First Search (BFS)**, tìm kiếm theo chiều rộng, giống như hỏi tất cả các phòng cách điểm xuất phát một cửa trước, rồi mới hỏi các phòng cách hai cửa. Nó dùng **hàng đợi FIFO**: phòng được đưa vào trước sẽ được lấy ra trước, như người xếp hàng.

Diễn tiến ví dụ:

| Lấy khỏi hàng đợi | Đưa thêm vào cuối hàng | Hàng đợi sau bước đó |
| --- | --- | --- |
| `S` | `A, B` | `A, B` |
| `A` | `C, D` | `B, C, D` |
| `B` | `E` | `C, D, E` |
| `C` | `G` | `D, E, G` |
| `D` | Không có | `E, G` |
| `E` | `G` đã được ghi nhận | `G` |

Khi lấy `G` ra, đường tìm được là `S → A → C → G`, dài 3 bước. Đường `S → B → E → G` cũng dài 3 bước. BFS gặp một trong các đường ngắn nhất theo số cạnh; nếu có nhiều đường cùng độ dài thì thứ tự hàng xóm quyết định nó trả về đường nào.

**Vì sao phải đánh dấu đã thăm?** Đồ thị có thể có vòng, chẳng hạn A đi tới B và B quay lại A. Nếu không ghi nhận trạng thái đã đưa vào hàng đợi, thuật toán có thể thêm cùng một phòng vô hạn lần. Ta thường lưu `visited` hoặc lưu nút cha để dựng lại đường đi.

### Mã Python cho BFS

```python
from collections import deque

graph = {"S": ["A", "B"], "A": ["C", "D"], "B": ["E"],
         "C": ["G"], "D": [], "E": ["G"], "G": []}

def bfs(start, goal):
    queue = deque([start])
    parent = {start: None}          # vừa đánh dấu đã thăm, vừa nhớ nút cha
    while queue:
        node = queue.popleft()      # lấy ở ĐẦU hàng đợi
        if node == goal:
            path = []
            while node is not None:  # lần ngược theo nút cha
                path.append(node)
                node = parent[node]
            return path[::-1]
        for nxt in graph[node]:
            if nxt not in parent:
                parent[nxt] = node
                queue.append(nxt)   # thêm vào CUỐI hàng đợi
    return None

print(bfs("S", "G"))  # ['S', 'A', 'C', 'G']
```

## DFS: đi sâu một nhánh rồi quay lại

**Depth-First Search (DFS)**, tìm kiếm theo chiều sâu, chọn một hàng xóm rồi tiếp tục đi sâu hết mức có thể trước khi quay lui. Nó dùng **ngăn xếp LIFO**: phần tử thêm sau được lấy ra trước. Nếu nhánh đầu dẫn vào ngõ cụt, nó quay lại điểm rẽ để thử nhánh khác.

Với thứ tự trên và luôn chọn hàng xóm chữ cái nhỏ trước, DFS đi như sau (đầu ngăn xếp nằm bên phải):

| Lấy khỏi ngăn xếp | Ngăn xếp sau bước đó | Ghi chú |
| --- | --- | --- |
| `S` | `B, A` | Đẩy B rồi A để A nằm trên cùng, được lấy trước |
| `A` | `B, D, C` | Đẩy D rồi C |
| `C` | `B, D, G` | Đẩy G |
| `G` | — | Gặp mục tiêu, dừng |

Kết quả cũng là `S → A → C → G`. Nhưng DFS **không bảo đảm** đây là đường ngắn nhất, nó chỉ trả về đường đầu tiên tìm thấy. DFS hữu ích khi muốn tìm *một* lời giải và đồ thị rộng khiến việc lưu cả một tầng như BFS tốn nhiều bộ nhớ. Đường DFS tìm được có thể vòng vèo. Trong đồ thị vô hạn hoặc có vòng mà không kiểm soát trạng thái, DFS còn có thể mải đi một nhánh và không bao giờ quay lại nhánh có lời giải.

## Chọn thuật toán theo câu hỏi

| Cần tìm | Cách thường bắt đầu | Điều cần nhớ |
| --- | --- | --- |
| Đường có ít cạnh nhất, mỗi cạnh cùng giá | BFS | Tốn bộ nhớ nếu mỗi tầng có rất nhiều nút |
| Một lời giải bất kỳ, muốn đi sâu trước | DFS | Không đảm bảo đường ngắn nhất; cần tránh mắc ở vòng lặp |
| Đường rẻ nhất khi mỗi cạnh có chi phí khác nhau | Dijkstra hoặc A* | BFS không tối ưu theo tổng chi phí khác nhau |

BFS chỉ đảm bảo ít bước nhất khi mục tiêu bài toán là số cạnh và mỗi bước có cùng chi phí. Nếu một con đường đi bộ mất 2 phút còn đường khác mất 40 phút, đếm số đoạn đường không đồng nghĩa với chọn đường nhanh nhất.

## Ví dụ đời thường

- Tìm một người trong danh bạ lớp theo từng nhóm bạn của bạn bè: BFS có thể tìm người ở "vòng quen biết gần nhất".
- Dò mê cung và chỉ cần biết có lối ra hay không: DFS đi một nhánh đến cuối rồi quay lại.
- Cần tuyến xe buýt ít phút nhất: phải đưa thời gian di chuyển vào chi phí và dùng thuật toán xét chi phí, thay vì chỉ đếm số lần đổi tuyến.

## Những chỗ dễ nhầm

- **Nhầm hàng đợi với ngăn xếp.** BFS lấy ở đầu hàng, DFS lấy ở trên cùng ngăn xếp.
- **Quên đánh dấu đã thăm.** Đồ thị có vòng sẽ khiến thuật toán chạy mãi.
- **Tin DFS luôn cho đường ngắn nhất.** DFS chỉ cho đường đầu tiên nó gặp.
- **Tin BFS luôn cho đường nhanh nhất** khi các cạnh có chi phí khác nhau.

## Tóm tắt

- BFS dùng hàng đợi FIFO, tìm theo từng tầng gần trước, cho đường ít cạnh nhất khi mọi cạnh cùng giá.
- DFS dùng ngăn xếp LIFO, đi sâu một nhánh rồi quay lại, tiết kiệm bộ nhớ nhưng không đảm bảo ngắn nhất.
- Cần đánh dấu nút đã thăm để tránh lặp vô hạn trong đồ thị có vòng.
- Khi chi phí các cạnh khác nhau, dùng Dijkstra hoặc A*.

## Tự kiểm tra

1. Trong ví dụ trên, đường `S → B → E → G` có bao nhiêu bước?
2. Nếu cạnh `B → E` mất 30 phút còn `S → A` chỉ mất 1 phút, BFS còn bảo đảm tìm đường nhanh nhất theo thời gian không?
3. Vì sao DFS dùng ngăn xếp còn BFS dùng hàng đợi?

**Đáp án.** (1) **Ba bước.** Vì mọi cạnh có cùng giá và BFS xét tầng gần trước, kết quả BFS trả về không dài hơn đường nào khác theo số cạnh. (2) Không. Bảo đảm của BFS chỉ nói về số cạnh; khi các cạnh có thời gian khác nhau phải dùng thuật toán xét tổng chi phí như Dijkstra hoặc A*. (3) Vì BFS cần xử lý nút vào trước ra trước để duyệt hết tầng gần rồi mới sang tầng xa (FIFO); DFS cần đi tiếp nút vừa thêm vào sau cùng để đi sâu (LIFO).

**Đọc thêm:** [BFS và DFS trong giáo trình CS188 của Berkeley](https://inst.eecs.berkeley.edu/~cs188/textbook/search/uninformed.html) và [lộ trình AI trên OLM](https://olm.vn/bg/tri-tue-nhan-tao).
