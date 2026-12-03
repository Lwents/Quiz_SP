# Bài toán ràng buộc: xếp lịch không bị trùng

**Mục tiêu:** Mô hình hóa được biến, miền giá trị và ràng buộc, rồi mô phỏng backtracking để giải một lịch thi nhỏ.

## Ôn lại kiến thức cần có

- **Bất đẳng thức và dấu khác.** $A \ne B$ nghĩa là $A$ và $B$ nhận giá trị khác nhau.
- **Tập hợp.** `{Sáng, Chiều}` là tập có hai phần tử; "x thuộc tập" nghĩa là x là một trong các phần tử.
- **Đồ thị** (các bài trước): nút nối với nhau bằng cạnh. Trong CSP, hai biến có ràng buộc với nhau thì nối bằng một cạnh.
- **Đệ quy / thử rồi quay lại:** giải một bài lớn bằng cách giải bài nhỏ hơn, và khi một cách thử không thành thì quay về bước trước để thử cách khác.

## Khi nào một bài toán là CSP?

**Constraint Satisfaction Problem (CSP)**, bài toán thỏa mãn ràng buộc, là bài toán cần gán giá trị cho nhiều biến sao cho mọi quy tắc đều được thỏa. Thay vì hỏi "đường nào tới đích?", ta hỏi "cách xếp nào hợp lệ?". Ba thành phần của một CSP:

1. **Biến:** điều cần quyết định.
2. **Miền giá trị:** những lựa chọn được phép cho biến đó.
3. **Ràng buộc:** quy tắc kết hợp các lựa chọn.

Ví dụ xếp lịch thi: biến là môn thi; miền là các ca thi; ràng buộc nói hai môn có sinh viên học chung không được thi cùng ca.

## Một ví dụ tự làm

Có ba môn `A`, `B`, `C` và hai ca `Sáng`, `Chiều`. Một số sinh viên học cả A với B, và một số học cả B với C. A và C không có sinh viên chung. Ta cần xếp sao cho không ai phải thi hai môn cùng lúc.

```text
Biến: A, B, C
Miền mỗi biến: {Sáng, Chiều}
Ràng buộc: A ≠ B; B ≠ C
```

Thử gán `B = Sáng`. Vì `A ≠ B`, A buộc phải là `Chiều`. Vì `B ≠ C`, C cũng phải là `Chiều`. Cách gán này hợp lệ: A và C trùng ca không sao vì chúng không có ràng buộc với nhau. Nếu đề yêu cầu cả ba môn không được trùng nhau thì hai ca không đủ; CSP giúp phát hiện mâu thuẫn đó thay vì xếp lịch bằng cách đoán.

## Backtracking: thử, kiểm tra, quay lại

**Backtracking** (quay lui) gán một biến, rồi kiểm tra xem ràng buộc nào đã bị vi phạm:

1. Chọn một môn chưa xếp.
2. Thử một ca còn trong miền của môn đó.
3. Nếu xung đột với lựa chọn đã gán, bỏ ca đó và thử lựa chọn khác.
4. Nếu không còn ca phù hợp, quay về môn trước để đổi lựa chọn.
5. Thành công khi mọi biến đều được gán và các ràng buộc đều đúng.

Quay lui không phải "làm sai thì đoán lại tùy ý"; thuật toán khôi phục trạng thái trước đó và thử nhánh kế tiếp có hệ thống.

### Ví dụ có quay lui thật sự

Năm môn A, B, C, D, E và ba ca (Sáng, Chiều, Tối). Hai môn có sinh viên chung thì không được cùng ca: `A≠B`, `A≠C`, `B≠C`, `B≠E`, `C≠E`, `D≠E`. Thử theo thứ tự A, B, C, D, E, mỗi biến thử ca theo thứ tự Sáng, Chiều, Tối:

| Bước | Hành động | Kết quả |
| --- | --- | --- |
| 1 | Gán A = Sáng | Hợp lệ |
| 2 | Thử B = Sáng | Xung đột với A, bỏ |
| 3 | Gán B = Chiều | Hợp lệ |
| 4 | Thử C = Sáng, C = Chiều | Xung đột với A, rồi với B |
| 5 | Gán C = Tối | Hợp lệ |
| 6 | Gán D = Sáng | Hợp lệ (D chỉ ràng buộc với E) |
| 7 | Thử E = Sáng, Chiều, Tối | Sáng trùng D, Chiều trùng B, Tối trùng C: **E hết lựa chọn** |
| 8 | **Quay lui**: bỏ D = Sáng | Trở về bước chọn D |
| 9 | Gán D = Chiều | Hợp lệ |
| 10 | Gán E = Sáng | Hợp lệ, **xong** |

Kết quả: A = Sáng, B = Chiều, C = Tối, D = Chiều, E = Sáng. Kiểm tra từng ràng buộc: cả sáu cặp đều khác ca.

## Chọn biến thông minh hơn

Nếu chọn biến tùy ý, có thể thử nhiều nhánh mới phát hiện cuối cùng vô nghiệm. Hai mẹo phổ biến:

- **MRV (biến ít lựa chọn nhất):** chọn biến đang còn ít giá trị hợp lệ nhất. Nếu một môn chỉ còn một ca thì nên xử lý ngay, trước khi lựa chọn khác làm ca đó biến mất.
- **Degree heuristic:** nếu nhiều biến cùng ít lựa chọn, chọn biến đang ràng buộc với nhiều biến chưa gán nhất. Xử lý nút "ảnh hưởng rộng" sớm thường giúp phát hiện xung đột sớm.

Sau khi gán một ca cho một biến, **forward checking** (kiểm tra tiến) loại ca đó khỏi miền của các biến có ràng buộc với nó. Nếu một biến nào đó hết sạch lựa chọn, ta biết phải quay lui ngay. Trong ví dụ trên, ngay sau bước 6 (D = Sáng), forward checking thấy miền của E trở thành rỗng (Sáng bị D loại, Chiều bị B loại, Tối bị C loại), nên quay lui ngay mà không cần thử từng ca của E.

## Những nơi CSP được dùng

- Xếp lịch thi, phòng học và ca trực.
- Tô màu bản đồ sao cho hai vùng giáp nhau khác màu.
- Điền Sudoku: ô là biến, chữ số là miền, hàng/cột/khối là ràng buộc.
- Gán nhân sự vào ca nhưng vẫn thỏa kỹ năng và giờ nghỉ.

Một số bài toán còn có **ràng buộc mềm** như "ưu tiên ca sáng" hoặc "giảm số phòng trống". Khi ấy, mục tiêu không chỉ tìm lời giải hợp lệ mà còn tối ưu mức độ hài lòng; cần tách quy tắc bắt buộc khỏi sở thích.

## Những chỗ dễ nhầm

- **Nhầm quay lui với đoán bừa.** Quay lui là thử có hệ thống nhánh kế tiếp.
- **Quên một ràng buộc** nên lịch xếp xong vẫn bị trùng.
- **Gộp ràng buộc bắt buộc với sở thích.** Hai loại này cần tách riêng.
- **Cho rằng luôn có lời giải.** Có bài vô nghiệm, ví dụ ba môn đôi một xung đột nhưng chỉ có hai ca.

## Tóm tắt

- CSP gồm biến, miền giá trị và ràng buộc.
- Backtracking: gán, kiểm tra, quay lui khi hết lựa chọn.
- MRV, degree heuristic và forward checking giúp phát hiện ngõ cụt sớm hơn.
- CSP dùng nhiều trong xếp lịch, tô màu, Sudoku.

## Tự kiểm tra

1. Nếu `A` và `B` có sinh viên học chung, ràng buộc là gì?
2. Nếu không còn ca hợp lệ cho B sau khi đã xếp A, thuật toán làm gì?
3. Ba môn đôi một đều có sinh viên chung nhưng chỉ có hai ca. Có lời giải không?

**Đáp án.** (1) $A \ne B$, tức không thi cùng ca. (2) Quay lui và thử đổi lựa chọn trước đó. (3) Không. Mỗi cặp phải khác ca nên cần ba ca khác nhau, mà chỉ có hai ca, nên bài vô nghiệm.

**Nguồn:** [Bài toán CSP trong giáo trình CS188 của Berkeley](https://inst.eecs.berkeley.edu/~cs188/textbook/csp/csps.html) và [lộ trình AI trên OLM](https://olm.vn/bg/tri-tue-nhan-tao).
