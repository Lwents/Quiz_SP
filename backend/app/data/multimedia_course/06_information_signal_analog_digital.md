# Thông tin, dữ liệu, tín hiệu: tín hiệu tương tự và tín hiệu số

**Mục tiêu:** Phân biệt thông tin, dữ liệu và tín hiệu; hiểu tín hiệu tương tự và tín hiệu số; tính được tốc độ bit từ số mức tín hiệu và thời gian truyền một mức.

## Ôn lại kiến thức cần có

- **Logarit cơ số 2** (Toán 11–12): $\log_2 2 = 1$, $\log_2 4 = 2$, $\log_2 8 = 3$, $\log_2 16 = 4$. Nó cho biết cần bao nhiêu bit để phân biệt một số lượng mức nhất định.
- **Chu kỳ và tần số** (Vật lý 11): chu kỳ $T$ là thời gian một dao động; tần số $f = 1/T$ tính bằng hertz (Hz). Một kilôhertz là 1000 Hz, một megahertz là $10^6$ Hz.
- **Điện áp** đo bằng vôn (V). Tín hiệu điện là điện áp thay đổi theo thời gian.
- **Đồ thị theo thời gian:** trục ngang là thời gian, trục dọc là biên độ (giá trị của tín hiệu).
- **Bit** là chữ số nhị phân 0 hoặc 1.

## Thông tin, dữ liệu và tín hiệu

| Khái niệm | Định nghĩa trong bài giảng | Ví dụ |
| --- | --- | --- |
| **Dữ liệu** | Các sự kiện, khái niệm hay chỉ thị được diễn tả dưới hình thức thích hợp để truyền, thông dịch hoặc xử lý bởi người hay máy | Dãy số 37,5 |
| **Thông tin** | Ý nghĩa mà con người gán cho dữ liệu theo các quy ước cụ thể | "Nhiệt độ cơ thể 37,5 độ C" |
| **Tín hiệu** | Dữ liệu đã được chuyển đổi, xử lý (mã hóa hoặc chuyển đổi) cho phù hợp với môi trường truyền | Điện áp biến thiên trên dây mang số 37,5 |

Cùng dãy số 37,5: nếu ta biết đó là nhiệt độ cơ thể thì nó là **thông tin**; khi được cất trong tệp thì nó là **dữ liệu**; khi được đổi thành điện áp để gửi đi thì nó là **tín hiệu**.

## Tín hiệu tương tự

**Tín hiệu tương tự** (analog) có **mức biên độ thay đổi liên tục theo thời gian**. Nó được đặc trưng bởi hai thông số:

- **Biên độ** của tín hiệu.
- **Độ rộng băng tần** (dải tần số tín hiệu chiếm).

Ví dụ trong slide:

- Tín hiệu **tiếng nói** có băng tần khoảng 20 đến 20 000 Hz. Tín hiệu **thoại** sau khi bỏ bớt tần số thấp và cao chỉ còn 300 đến 3400 Hz.
- Tín hiệu **video** hệ PAL có độ rộng khoảng 6,5 MHz (theo slide).

Băng thông của tín hiệu thoại là $3400 - 300 = 3100$ Hz, hẹp hơn nhiều so với tiếng nói đầy đủ ($20\,000 - 20 \approx 19\,980$ Hz). Vì vậy điện thoại truyền được giọng nói nhưng nghe không hay bằng nhạc chất lượng cao.

## Tín hiệu số

**Tín hiệu số** (digital) có **mức biên độ biến đổi rời rạc theo thời gian**: chỉ có một số mức nhất định. Hai thông số đặc trưng:

- **Số mức tín hiệu** truyền đi.
- **Tốc độ bit (baud):** cho biết lượng thông tin mà tín hiệu mang trong mỗi giây.

**Quan hệ giữa số mức và số bit:** nếu tín hiệu có $M$ mức thì mỗi mức mang $\log_2 M$ bit.

| Số mức $M$ | Bit mỗi mức $\log_2 M$ |
| --- | --- |
| 2 | 1 |
| 4 | 2 |
| 8 | 3 |
| 16 | 4 |

### Ví dụ hai mức

Một mức tương đương 1 bit. Nếu $0\ \text{V} = $ bit 0 và $5\ \text{V} = $ bit 1, mỗi mức kéo dài $t_b$ giây thì **tốc độ bit** là $v_b = 1/t_b$ (bit trên giây).

- Nếu $t_b = 1$ ms thì $v_b = 1 / 0{,}001 = 1000$ bit/s.

### Ví dụ bốn mức

Mỗi mức tương ứng hai bit. Bảng đổi mức theo slide:

| Điện áp | Bit |
| --- | --- |
| $+2$ V | 00 |
| $+4$ V | 11 |
| $-2$ V | 01 |
| $-4$ V | 10 |

Khi nhận chuỗi mức $+4\ \text{V},\ -2\ \text{V},\ +2\ \text{V}$ ta đọc được các bit $11\ 01\ 00$, tức 6 bit chỉ bằng 3 mức.

**Baud** liên quan tới thời gian truyền **một mức tín hiệu**: nếu mỗi mức kéo dài 0,5 ms thì tốc độ là $1/0{,}0005 = 2000$ mức mỗi giây (2000 baud). Với bốn mức, mỗi mức mang 2 bit nên tốc độ bit là $2000 \times 2 = 4000$ bit/s. Nhờ dùng nhiều mức hơn, cùng một tốc độ baud ta gửi được nhiều bit hơn.

## Những chỗ dễ nhầm

- **Nhầm tốc độ baud với tốc độ bit.** Chỉ khi tín hiệu có hai mức thì hai tốc độ này bằng nhau; với $M$ mức, tốc độ bit bằng baud nhân $\log_2 M$.
- **Nhầm thông tin với dữ liệu.** Dữ liệu chưa có ý nghĩa gắn với quy ước; thông tin là ý nghĩa đó.
- **Cho rằng tín hiệu số luôn tốt hơn tín hiệu tương tự.** Tín hiệu số dễ khôi phục và nén, nhưng cần đổi (lấy mẫu) từ tín hiệu tự nhiên.
- **Quên đơn vị:** Hz, kHz, MHz khác nhau 1000 lần.

## Tóm tắt

- Dữ liệu được người gán ý nghĩa thành thông tin; mã hóa cho hợp với đường truyền thì thành tín hiệu.
- Tín hiệu tương tự liên tục (biên độ, băng tần); tín hiệu số rời rạc (số mức, tốc độ bit).
- Với $M$ mức, mỗi mức mang $\log_2 M$ bit; tốc độ bit $=$ baud $\times \log_2 M$.

## Tự kiểm tra

1. Tín hiệu thoại có băng tần từ 300 Hz đến 3400 Hz. Độ rộng băng tần là bao nhiêu?
2. Tín hiệu 8 mức mang bao nhiêu bit mỗi mức?
3. Mỗi mức tín hiệu kéo dài 0,25 ms và tín hiệu có 4 mức. Tính tốc độ baud và tốc độ bit.

**Đáp án.** (1) $3400 - 300 = 3100$ Hz. (2) $\log_2 8 = 3$ bit. (3) Tốc độ baud $= 1 / 0{,}00025 = 4000$ mức mỗi giây. Mỗi mức mang $\log_2 4 = 2$ bit nên tốc độ bit $= 4000 \times 2 = 8000$ bit/s.
