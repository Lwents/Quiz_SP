# Các loại trễ trong truyền thông

**Mục tiêu:** Phân biệt các loại trễ (méo, mã hóa nguồn, đóng gói, đồng bộ và tốc độ phát, truyền dẫn, xử lý) và tính được trễ đồng bộ và trễ truyền dẫn bằng công thức.

## Ôn lại kiến thức cần có

- **Thời gian $=$ quãng đường chia tốc độ**, $t = s / v$ (Vật lý 10). Đi 100 km với tốc độ 50 km/h mất $100 / 50 = 2$ giờ.
- **Đổi đơn vị thời gian:** $1\ \text{s} = 1000\ \text{ms}$ (mili giây); $1\ \text{ms} = 1000\ \mu\text{s}$ (micro giây). $0{,}005\ \text{s} = 5\ \text{ms}$.
- **Đổi đơn vị lượng dữ liệu:** 1 byte $= 8$ bit; 1 gói 300 byte có $300 \times 8 = 2400$ bit.
- **Tốc độ truyền dữ liệu** (bit trên giây, b/s): lượng bit đưa lên đường truyền mỗi giây.
- **Tốc độ lan truyền của tín hiệu** trong cáp xấp xỉ $2 \times 10^8$ m/s (thấp hơn tốc độ ánh sáng trong chân không $3 \times 10^8$ m/s).

## Vì sao có độ trễ?

Một thông điệp không tới đích ngay lập tức. Nó phải được biến đổi, đóng gói, đẩy lên đường truyền, đi qua khoảng cách và được xử lý ở hai đầu. Mỗi bước tốn một khoảng thời gian gọi là **trễ**. Tổng các trễ quyết định thông điệp tới đích sau bao lâu, đặc biệt quan trọng với gọi thoại và họp video.

## Các loại trễ

| Loại trễ | Nguyên nhân | Có tính được bằng công thức không? |
| --- | --- | --- |
| **Trễ méo** | Tín hiệu gồm nhiều thành phần tần số, mỗi thành phần đi trên đường truyền trễ khác nhau; tới bên thu gây giao thoa tần số | Không (hiện tượng vật lý) |
| **Trễ mã hóa nguồn** | Khi biến đổi tín hiệu từ dạng này sang dạng khác, ví dụ từ tương tự sang số hoặc ngược lại | Phụ thuộc thiết bị |
| **Trễ đóng gói** | Phụ thuộc loại thông tin được đóng gói (dòng thoại hay số liệu) và tốc độ xử lý dữ liệu của máy tính | Phụ thuộc thiết bị |
| **Trễ đồng bộ và tốc độ phát** | Thời gian để máy tính đưa toàn bộ bit lên mạng với tốc độ phát nhất định | **Có** |
| **Trễ truyền dẫn** | Tín hiệu cần thời gian để đi qua khoảng cách giữa hai điểm; **không thể tránh khỏi** | **Có** |
| **Trễ xử lý** | Thời gian thiết bị thu và phát xử lý mỗi gói | Cho trước trong đề |

### Công thức hai loại trễ chính

Trễ đồng bộ (đưa dữ liệu lên mạng) và trễ truyền dẫn (tín hiệu đi qua khoảng cách):

$$t_s = \frac{N}{v} \qquad t_p = \frac{S}{v_p}$$

Trong đó $t_s$ là trễ đồng bộ, $N$ là tổng số bit truyền, $v$ là tốc độ phát; $t_p$ là trễ truyền dẫn, $S$ là khoảng cách và $v_p$ là tốc độ truyền lan.

Hai trễ này khác bản chất:

- Trễ đồng bộ phụ thuộc **lượng dữ liệu** và **tốc độ phát**. Gửi nhiều bit hơn hoặc phát chậm hơn thì lâu hơn.
- Trễ truyền dẫn phụ thuộc **khoảng cách** và **tốc độ lan truyền**. Không phụ thuộc lượng dữ liệu.

## Ví dụ có số

**Ví dụ 1: trễ đồng bộ.** Gửi một tệp 1 MB, tức $1\,000\,000 \times 8 = 8\,000\,000$ bit.

- Tốc độ phát 8 Mb/s ($8 \times 10^6$ b/s): $t = 8\,000\,000 / 8\,000\,000 = 1$ giây.
- Tốc độ phát 1 Mb/s: $t = 8\,000\,000 / 1\,000\,000 = 8$ giây.

**Ví dụ 2: trễ truyền dẫn.** Hai điểm cách nhau 1000 km $= 10^6$ m, tốc độ lan truyền $2 \times 10^8$ m/s.

$$t_p = \frac{10^6}{2 \times 10^8} = 0{,}005\ \text{s} = 5\ \text{ms}$$

Nếu khoảng cách chỉ 1000 m: $t = 1000 / (2 \times 10^8) = 5 \times 10^{-6}$ s $= 0{,}005$ ms, rất nhỏ so với trễ đồng bộ.

**Ví dụ 3: tổng trễ.** Gửi một gói 300 byte (2400 bit) đi 1000 km, tốc độ phát 33 600 b/s, trễ xử lý 2 ms:

- Trễ đồng bộ: $2400 / 33\,600 \approx 0{,}0714$ s $\approx 71{,}4$ ms.
- Trễ truyền dẫn: 5 ms.
- Trễ xử lý: 2 ms.
- Tổng $\approx 71{,}4 + 5 + 2 = 78{,}4$ ms.

Ở tốc độ thấp như thế, trễ đồng bộ là phần chiếm nhiều nhất; ở mạng tốc độ rất cao thì trễ truyền dẫn mới là phần đáng kể.

## Những chỗ dễ nhầm

- **Nhầm trễ đồng bộ với trễ truyền dẫn.** Một cái do tốc độ phát, một cái do khoảng cách.
- **Quên đổi byte ra bit** khi dùng tốc độ đo bằng bit/s.
- **Sai đơn vị thời gian.** Đổi giây ra mili giây bằng cách nhân 1000.
- **Nghĩ tăng tốc độ phát làm giảm trễ truyền dẫn.** Trễ truyền dẫn chỉ phụ thuộc khoảng cách và tốc độ lan truyền, nên không đổi.

## Tóm tắt

- Có nhiều loại trễ: méo, mã hóa nguồn, đóng gói, đồng bộ và tốc độ phát, truyền dẫn, xử lý.
- $t_s = N / v$ (số bit chia tốc độ phát); $t_p = S / v_p$ (khoảng cách chia tốc độ lan truyền).
- Trễ truyền dẫn không thể tránh khỏi; trễ đồng bộ giảm khi tăng tốc độ phát.
- Tổng trễ là tổng các thành phần.

## Tự kiểm tra

1. Gửi một gói 500 byte ở tốc độ phát 40 000 b/s. Trễ đồng bộ là bao nhiêu ms?
2. Hai trạm cách nhau 2000 km, tốc độ lan truyền $2 \times 10^8$ m/s. Trễ truyền dẫn là bao nhiêu ms?
3. Nếu tăng tốc độ phát lên gấp đôi thì trễ nào thay đổi?

**Đáp án.** (1) $500 \times 8 = 4000$ bit; $4000 / 40\,000 = 0{,}1$ s $= 100$ ms. (2) $2000\ \text{km} = 2 \times 10^6$ m; $2 \times 10^6 / (2 \times 10^8) = 0{,}01$ s $= 10$ ms. (3) Chỉ trễ đồng bộ giảm một nửa; trễ truyền dẫn không đổi vì chỉ phụ thuộc khoảng cách và tốc độ lan truyền.
