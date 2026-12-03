# Bài 18: Đối ngẫu — đổi góc nhìn để giải bài toán

**Mục tiêu:** Nắm trực giác của bài toán nguyên thủy, bài toán đối ngẫu và vì sao SVM có thể tìm lề bằng cách nhìn các mẫu dữ liệu.

## Ôn lại kiến thức cần có

- **Bất đẳng thức tuyến tính:** ví dụ $2x + 3y \le 12$ cắt mặt phẳng làm hai nửa.
- **Tối đa hóa và tối thiểu hóa:** tìm giá trị lớn nhất hoặc nhỏ nhất của một biểu thức dưới điều kiện cho trước.
- **Bài toán tối ưu có ràng buộc** (bài trước): hàm mục tiêu cùng miền khả thi.
- **Tích vô hướng:** $a \cdot b = a_1 b_1 + a_2 b_2$ đo mức hai vector "cùng hướng".
- **Support vector** (bài sau): điểm sát đường biên quyết định vị trí đường biên trong SVM.

## Một bài toán, hai cách đặt câu hỏi

Một bài toán tối ưu thường được viết ở dạng **primal** (nguyên thủy): chọn các biến để tối ưu hàm mục tiêu và thỏa ràng buộc. Đôi khi ta có thể xây dựng một bài toán liên quan gọi là **dual** (đối ngẫu), trong đó các biến mới biểu diễn mức độ quan trọng ("giá") của từng ràng buộc.

Ví dụ đời thường: một trường muốn xếp lịch sao cho giảm số ca học nhưng vẫn không xếp hai lớp cùng phòng. Ở góc primal ta quyết định lịch. Ở góc dual ta có thể gán "giá" cho từng ràng buộc để thấy điều gì đang siết bài toán mạnh nhất. Đây chỉ là phép so sánh để hình dung, không phải công thức giải lịch cụ thể.

## Cận trên và khoảng cách giữa hai cách nhìn

Với bài toán tối đa hóa, mọi giá trị đối ngẫu khả thi cho một **cận trên** của lợi nhuận tốt nhất (với bài toán tối thiểu hóa thì ngược lại: cận dưới). Khoảng cách giữa hai giá trị cho biết ta còn cách nghiệm tối ưu bao xa. Với điều kiện thích hợp của bài toán lồi, hai giá trị trùng nhau; đó gọi là **đối ngẫu mạnh**.

Không phải cứ viết ra một dual là tự động có hai giá trị bằng nhau. Cần thỏa các giả thiết toán học. Khi mới học, hãy giữ ý chính: biến đối ngẫu mã hóa ràng buộc và có thể biến một bài toán khó thành dạng tiện tính hơn.

## Ví dụ bài toán làm bánh

Một tiệm có 12 kg bột. Mỗi ổ bánh mì dùng 2 kg và lãi 4 nghìn đồng; mỗi bánh muffin dùng 3 kg và lãi 5 nghìn. Gọi $x$ là số ổ bánh mì, $y$ là số muffin.

**Bài toán primal:**

$$\max\ 4x + 5y \quad \text{khi}\ 2x + 3y \le 12,\ x, y \ge 0$$

Lợi nhuận mỗi kg bột: bánh mì $4/2 = 2$ nghìn đồng, muffin $5/3 \approx 1{,}67$ nghìn đồng. Bánh mì sinh lời hơn trên mỗi kg, nên dùng hết bột làm bánh mì: $x = 6$, $y = 0$, lãi $4 \times 6 = 24$ nghìn.

**Bài toán dual.** Gán cho mỗi kg bột một giá trị $\lambda$ nghìn đồng. Để giá trị bột đủ bù lợi nhuận của từng loại bánh cần:

- Bánh mì: $2\lambda \ge 4$, tức $\lambda \ge 2$.
- Muffin: $3\lambda \ge 5$, tức $\lambda \ge 5/3$.

Ta muốn giá trị của toàn bộ lượng bột là thấp nhất:

$$\min\ 12\lambda \quad \text{khi}\ \lambda \ge 2,\ \lambda \ge \tfrac{5}{3}$$

Giá trị nhỏ nhất khả thi là $\lambda = 2$, cho $12 \times 2 = 24$ nghìn đồng.

Cả hai bài toán cho cùng 24 nghìn đồng, nên đây là đối ngẫu mạnh. Có thể đọc $\lambda = 2$ như "giá ngầm" của 1 kg bột: thêm 1 kg bột thì lãi tăng 2 nghìn đồng. Muffin không đáng làm vì $3\lambda = 6 > 5$: dùng 3 kg bột (trị giá 6 nghìn) chỉ thu về 5 nghìn.

Ví dụ này giả sử số bánh chia liên tục; tiệm thật thường phải dùng số nguyên, nên không bê kết quả này vào vận hành nếu chưa xét điều đó.

## Liên hệ với SVM

Trong SVM tuyến tính, primal tìm siêu phẳng có lề rộng. Dạng dual diễn tả nghiệm thông qua các mẫu huấn luyện và hệ số $\alpha_i \ge 0$ của chúng:

$$w = \sum_{i} \alpha_i y_i x_i$$

Chỉ một số điểm nằm sát đường biên có $\alpha_i$ khác 0; đó là **support vectors**. Dạng dual chỉ dùng tích vô hướng $x_i \cdot x_j$ giữa các điểm, nên ta có thể thay tích đó bằng một kernel để tính độ giống nhau trong không gian đặc trưng lớn mà không cần tạo toàn bộ tọa độ mới (bài 21).

Đây là lý do duality không chỉ là phép biến đổi ký hiệu trong giáo trình: nó giải thích vì sao SVM dùng được kernel.

## Những chỗ dễ nhầm

- **Nhầm primal với dual.** Primal có biến là quyết định (số bánh); dual có biến là giá của ràng buộc (giá bột).
- **Tưởng dual luôn bằng primal.** Cần điều kiện (ví dụ bài toán lồi và có điểm khả thi chặt).
- **Đọc $\lambda$ như xác suất.** Nó là "giá", có đơn vị theo hàm mục tiêu.
- **Quên tính nguyên.** Kết quả liên tục không chắc dùng được khi biến phải nguyên.

## Tóm tắt

- Primal chọn biến quyết định; dual gán giá cho ràng buộc.
- Giá trị dual cho cận của giá trị primal; với bài toán lồi thích hợp hai giá trị bằng nhau.
- Ví dụ tiệm bánh: primal 24, dual $\lambda = 2$ cho 24.
- SVM dual dùng tích vô hướng giữa các điểm nên mở đường cho kernel.

## Tự kiểm tra

1. Trong cách nhìn dual, biến mới thường gắn với điều gì?
2. Vì sao dual hữu ích cho SVM?
3. Ở tiệm bánh, nếu có 13 kg bột (primal), lợi nhuận tối đa là bao nhiêu và tăng bao nhiêu so với 12 kg?

**Đáp án.** (1) Mức độ quan trọng/giá của một ràng buộc. (2) Nó viết nghiệm theo dữ liệu huấn luyện và tạo cơ sở cho support vectors cùng kernel. (3) Làm $6{,}5$ ổ bánh mì (chia liên tục): lãi $4 \times 6{,}5 = 26$ nghìn, tăng 2 nghìn, đúng bằng giá ngầm $\lambda = 2$.

**Nguồn tham khảo:** [Bài 18 về duality](https://machinelearningcoban.com/).
