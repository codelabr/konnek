# Tự làm một "Slack" chạy trên server riêng: 4 quyết định kiến trúc và cái giá phải trả

*Điện thoại chạy ngay trong trình duyệt, phần đăng nhập mình nhất quyết không tự viết, một database "chán òm", và một dòng cấu hình RabbitMQ khiến mình nhớ mãi.*

Thử hỏi một doanh nghiệp: tin nhắn nội bộ của anh chị đang nằm ở đâu? Câu trả lời thật thường là: "Ở ba nơi, mà chẳng nơi nào là của mình." Chat nằm trên cloud của hãng này, họp video trên cloud của hãng kia, còn tổng đài thì nằm một góc trong phòng server, chẳng nối với cái gì.

Với đa số công ty, vậy cũng chẳng sao. Nhưng với ngân hàng, bệnh viện hay cơ quan nhà nước, đó là chuyện sớm muộn gì cũng bị kiểm toán gọi tên.

Thế là mình làm ra thứ mình muốn dùng: chat, gọi video và điện thoại văn phòng gói trong một ứng dụng web, chạy trên chính server của doanh nghiệp. Nó tên là Konnek, mã nguồn mở, đang ở bản 0.1.0. Nói vui thì: chạy ngon rồi, nhưng đừng vội đem đi vận hành ngân hàng.

Trong số những quyết định phía sau nó, có bốn cái đáng để kể. Mình kể lần lượt, kể cả những chỗ phải trả giá.

## 1. Điện thoại phải nằm trong trình duyệt

Doanh nghiệp càng coi trọng chuyện tự giữ dữ liệu thì càng hay có tổng đài riêng: một con PBX trong phòng server, mỗi chỗ ngồi một chiếc điện thoại bàn, và một lịch sử cuộc gọi từ hồi lắp đến giờ chưa ai mở.

Bắt họ bỏ tổng đài là chuyện không tưởng. Nên Konnek cắm thẳng vào nó. Admin nhập thông tin PBX một lần, cấp cho mỗi người một số máy lẻ. Sau đó trình duyệt tự đăng ký với PBX qua SIP over WebSocket. Tiếng nói đi thẳng từ trình duyệt tới tổng đài, server Konnek không nghe được chữ nào. Mình đã chạy thử với Asterisk.

Thay đổi hằng ngày thì nhỏ thôi, nhưng chính những cái nhỏ đó mới đáng giá. Số gọi đến mà có trong danh bạ thì hiện tên. Gọi với đồng nghiệp xong, cuộc gọi nằm ngay trong khung chat với người đó. Vừa cúp máy với khách là nhắn được cho team sales trong cùng một cửa sổ. Làm ở nhà? Số máy lẻ đi theo bạn luôn.

Có hai cái "nhưng". Tổng đài phải hỗ trợ WebRTC: Asterisk và FreeSWITCH thì có, tổng đài đời cũ có khi phải thêm gateway. Và cuộc gọi chỉ đổ chuông khi bạn đang mở Konnek. Mình từng làm cả app mobile, rồi xóa đi, vì hai client là tính năng nào cũng phải làm hai lần. Nên gập laptop lại là số máy lẻ cũng đi ngủ.

## 2. Mình nhất quyết không tự viết phần đăng nhập

Thử đếm số tài khoản trong một công ty: chat, wiki, Git, ERP, phần mềm nhân sự. Mỗi lần có người nghỉ, IT phải khóa từng cái một. Và kiểu gì cũng sót một cái.

Nên Konnek không bao giờ thấy mật khẩu đăng nhập của ai. Việc đăng nhập đi qua Keycloak, một identity server mã nguồn mở, theo chuẩn OpenID Connect. Xác thực hai lớp, chính sách mật khẩu, khóa tài khoản khi nhập sai: tất cả nằm ở Keycloak, không nằm trong code của mình.

Công ty đang dùng Active Directory hay Microsoft 365 thì nối Keycloak vào đó, nhân viên đăng nhập bằng đúng tài khoản vẫn dùng hằng ngày. Công ty chưa có gì thì Keycloak thành nơi quản lý tài khoản đầu tiên, hệ thống nào đến sau cũng nối vào y như vậy. (Konnek chưa cấu hình sẵn kiểu nào, cả hai đều chỉ là thiết lập trong Keycloak.)

Nói với sếp thì một câu là đủ: khóa một tài khoản, người đó mất quyền vào chat, wiki lẫn Git.

Tự viết đăng nhập được không? Cái form thì được. Còn xác thực hai lớp, quên mật khẩu, chống dò mật khẩu, thêm trang quản trị mà không hở chỗ nào, thì đó là nguyên một sản phẩm. Auth0 với Okta nằm trên cloud của người khác, dùng thì mất luôn ý nghĩa của việc tự host. Authentik và Zitadel đều ổn, chỉ là còn non. Keycloak thì đã hơn mười năm tuổi, có Red Hat đứng sau, và đội IT nào cũng từng nghe tên.

Cái giá là nó nặng. Thêm một service Java phải nuôi, cần một tên miền riêng, và muốn trang đăng nhập trông "cùng một nhà" với sản phẩm thì phải bỏ công ra làm.

## 3. Tin nhắn vẫn nằm trong MySQL "chán òm"

Bài nào bàn về kiến trúc chat rồi cũng có câu: đến lúc nào đó, tin nhắn phải chuyển sang Cassandra hoặc MongoDB. Mình vẫn để trong MySQL.

Bắt đầu từ cách đọc. Gần như mọi truy vấn đều là một biến thể của "lấy 50 tin mới nhất trong phòng này". Có index trên phòng và ID tin nhắn thì truy vấn đó tốn gần như nhau, dù bảng có một triệu hay một trăm triệu dòng.

Rồi nhìn vào lúc gửi tin. Konnek kiểm tra người gửi có trong phòng không, cập nhật trạng thái đã đọc, xếp lịch cập nhật cho search, tất cả trong một transaction. Tách tin nhắn sang database khác là tự rước việc dựng lại sự nhất quán đó.

Rồi hỏi xem ai là người gánh. Konnek là phần mềm tự host. Thêm một database là thêm một thứ đội IT của khách phải backup, theo dõi, nâng cấp, có khi lúc 2 giờ sáng. Mà MySQL thì gần như ai cũng biết.

Cuối cùng là quy mô. Công ty 1.000 người, mỗi người 100 tin một ngày, một năm ra khoảng 36 triệu tin. Discord [chuyển sang Cassandra rồi ScyllaDB](https://discord.com/blog/how-discord-stores-trillions-of-messages) vì họ lưu cả nghìn tỷ tin nhắn. Còn Slack, vốn gần với Konnek hơn nhiều, [vẫn chạy trên MySQL](https://slack.engineering/scaling-datastores-at-slack-with-vitess/), có thêm Vitess ở trên.

Cú lợi lớn nhất không đến từ database mới, mà từ việc lưu ít đi. Ngày trước read receipt là mỗi người, mỗi tin nhắn một dòng. Một tin trong channel 200 người có thể đẻ ra 200 dòng chỉ để nói "có người xem rồi". Giờ mỗi người chỉ giữ một con số cho mỗi phòng: tin cuối cùng đã đọc. Hết.

Vẫn còn dư địa. Read replica đã chạy được, chính sách retention tự dọn tin cũ, Meilisearch lo tìm kiếm toàn văn, còn chia bảng theo thời gian thì để dành cho ngày cần đến.

Thế còn PostgreSQL? Nói thật, dùng PostgreSQL cũng ổn y vậy. Chọn một database nhàm chán rồi dùng cho tử tế quan trọng hơn chuyện chọn cái nào. Dữ liệu của Keycloak cũng nằm chung trong MySQL đó, nên cả hệ thống chỉ có một loại database.

## 4. Thêm server, không sửa code

Scale một website bình thường gần như chẳng có gì để kể: thêm server, server nào cũng trả lời được request nào. Chat thì khác. Mỗi người dùng giữ một kết nối mở tới đúng một server. Alice ở server 1, Bob ở server 2, thì tin của Alice phải tìm đường sang bên kia. Ai đang online, ai đang gõ, máy ai đang đổ chuông, nhìn từ server nào cũng phải giống nhau.

Konnek chia việc cho ba "nhân vật". RabbitMQ là bưu điện, chuyển tin giữa các server. Redis là tấm bảng chung: ai online, ai ở phòng nào, giới hạn tần suất, trạng thái cuộc gọi. Khi một tài khoản bị khóa, Redis cũng là kênh để mọi server biết tin và ngắt kết nối của người đó. MySQL là sổ cái. Tin nhắn được lưu xong mới được gửi đi, client kết nối lại thì tự tải những gì đã lỡ. RabbitMQ có hôm dở chứng thì tin đến muộn, chứ không mất.

Server nào cũng chạy cùng một image, hoặc làm node `api` phục vụ người dùng, hoặc làm `worker` chạy việc nền, và một khóa trong Redis bảo đảm mỗi việc chỉ chạy đúng một lần. Server có thể sập bất cứ lúc nào, và server đã sập thì không tự dọn dẹp được. Vì vậy cứ 10 giây mỗi server lại gia hạn một key "còn sống" trong Redis. Server chết thì key hết hạn trong vòng 30 giây, và các phiên của nó không còn được tính vào trạng thái online của ai nữa. Người dùng nào có trình duyệt kết nối lại sang server khác thì vẫn online; số còn lại chuyển offline khi heartbeat của chính họ hết hạn, sau khoảng 90 giây.

Giờ đến chuyện RabbitMQ.

Mỗi phiên trình duyệt có một queue riêng. Mình đặt các queue đó là `auto-delete` cho chúng tự dọn dẹp. Nghe rất có trách nhiệm, đúng không?

Có trách nhiệm quá mức. Mỗi lần reconnect hay React re-render là có một lần unsubscribe, và RabbitMQ xóa queue ngay tắp lự. STOMP plugin của nó lại không khai báo lại một queue đã khai báo trên cùng kết nối. Thế là lần subscribe kế tiếp thất bại, và RabbitMQ đóng luôn cả phiên.

Cách sửa thì nhỏ: cho queue không dùng đến tự hết hạn sau 60 giây, thay vì xóa ngay. Bài học thì lớn hơn cái fix: trong hệ thống phân tán, "dọn ngay cho sạch" nhiều khi có nghĩa là xóa đúng thứ người ta sắp dùng.

Có một thứ mình chưa đưa ra được: số liệu load test. Thiết kế đã sẵn sàng để scale ngang, nhưng một server gánh được bao nhiêu người thì mình chưa đo. Đó là bài tiếp theo.

## Konnek đang ở đâu

Chat, gọi video, điện thoại ngay trong trình duyệt, đăng nhập một lần, có audit log, và mọi thành phần nằm trên server của bạn. Nó chạy được rồi. Cái nó chưa có là vài tháng sống thật trong một doanh nghiệp, và đó là bước tiếp theo. *[Bạn đang tìm gì: một công ty dùng thử, người test, hay contributor.]*

Nếu bạn đang làm dịch vụ IT, hãy để ý cái license: Apache-2.0, tức là bạn được triển khai Konnek cho khách hàng và tính phí cho phần việc đó. Nếu thử, kể mình nghe kết quả nhé.

Code, video demo và hướng dẫn cài đặt trong mười phút đều có trên GitHub: [github.com/codelabr/konnek](https://github.com/codelabr/konnek).

Vậy trong bốn quyết định trên, bạn sẽ làm khác ở chỗ nào?
