# Chuyển trang admin và public, ngày 23/12/2026

Click tới khi nội dung thật hiện ra, trung vị (ms). Chromium, bản production build, 60 bài mẫu, cache trình duyệt ấm, dừng 600 ms trước mỗi click. Mạng và DB là độ trễ mô phỏng, chưa đo trên deployment.

| Trường hợp | Trước (3f57ded) | Sau |
|---|---:|---:|
| Admin, mạng 120 ms, DB 4 ms | 180 | 40 |
| Admin, mạng 0 ms, DB 85 ms (local nối Neon) | 305 | 39 |
| — trong đó mở Settings / mở bài để sửa, mạng 120 ms | 168 / 183 | 157 / 174 |
| Public, có rê chuột 150 ms trước khi bấm | 140 | 13 |
| Public, bấm ngay không rê chuột | 144 | 145 |

SQL mỗi vòng 8 bước trong admin: 89 → 53.

## Điều gì thay đổi

- AdminLink tải trước Dashboard, Posts, Collections, Comments. Editor và Settings chép dữ liệu vào form nên luôn tải mới, chỉ có thanh tiến trình sau 200 ms.
- admin/lib/freshness.ts bỏ bản tải trước sau khi Editor lưu. Bản cũ hơn 30 giây được làm mới ngầm khi mở trang. Thao tác ghi mới không gọi router.refresh() thì phải gọi markStale().
- Phiên và quyền đọc trong một truy vấn (getSessionRole) thay vì hai truy vấn nối tiếp. Danh sách bài admin không lấy body_md từ DB nữa.
- IntentLink (trước là ArticleLink) dùng thêm cho menu, bài cũ hơn và collection.
- Không dùng loading.tsx: React giữ khung chờ khoảng 300 ms, lâu hơn thời gian tải thật.

Đo lại: npm run build rồi node scripts/bench-pages.mjs --net=120 --db=4. Thêm --cold để đo khi chưa có cache trình duyệt. Script cần Playwright và chỉ dùng dữ liệu mẫu trong RAM.

---

# Khách đọc blog trên trang công khai

## Kiểm tra chuyển trang với Neon ngày 22/12/2026

Chạy npm run build rồi npm run preview và mở http://127.0.0.1:3100. Cổng 3000 vẫn dùng cho dev. Preview dùng DATABASE_URL hiện có, chỉ thử thao tác đọc. Build lại và khởi động lại preview khi code thay đổi.

So sánh bản tối ưu vòng trước (loading.tsx chung) với bản mới (bỏ loading.tsx và bật prefetch Blog, Diary trên Home). Chrome headless không đăng nhập, Next local dùng Neon. Đơn vị ms, trung vị 5 lượt.

| Luồng | Production local trước | Production local sau | Dev sau |
|---|---:|---:|---:|
| Home → Blog | 334 | 33 | 358 |
| Home → Diary | 332 | 35 | 282 |
| Blog → bài đầu danh sách | 58 | 64 | 344 |

Tải lại trang nguồn, đợi React gắn sự kiện rồi chờ 750 ms, lượt 2 và 4 có hover 250 ms cuối. Tính từ DOM click tới frame đúng đường dẫn và tiêu đề có chiều cao. Trong bản mới, 4/5 lượt vào Blog và 5/5 lượt vào Diary không phát sinh thêm request RSC trong khoảng đo. Với bài viết, 3 click trực tiếp mất 79, 65, 64 ms và 2 click sau hover mất 35, 42 ms. Chưa thấy mở bài nhanh thêm so với vòng trước.

Khung chờ cũ hiện sau 8–43 ms ở Blog hoặc Diary, nội dung mới hiện khoảng 330 ms. Hai thay đổi triển khai cùng lúc, chưa tách tác động riêng. Tải trước có thể tốn thêm request dù khách không bấm. Chưa đo click ngay khi trang vừa mở, cache lạnh, phiên đăng nhập hay deployment thực tế ở vòng này. Dev chạy một phần cùng lúc build hoặc benchmark khác. Thấy chỉ báo Rendering trong nextjs-portal ở dev, không thấy ở production local. Không tái hiện mức một giây trong nhóm mẫu này.

## Vòng trước với database mẫu (có loading.tsx)
Ngày 22/12/2026. So sánh master 3895d65 trích xuất sạch và working tree dev/optimize. Tất cả lượt đo dưới đây dùng khách không đăng nhập, không cookie. Đã hoàn tác thay đổi truy vấn xác thực admin.

## Từ lúc bấm tới tiêu đề bài viết

Chrome headless trên localhost, trang /blog → bài Sample 30. Trung vị của 10 lượt mỗi trường hợp, bỏ một lượt làm nóng mỗi nhóm.

| Thao tác | Master | Bản tối ưu |
|---|---:|---:|
| Click trực tiếp | 81 ms | 74 ms |
| Rê chuột 250 ms trước khi click | 82,5 ms | 49 ms |

Mỗi lượt tải lại danh sách, dùng click qua DOM sau khi trang ổn định và kiểm tra article h1 có đúng tiêu đề, chiều cao khác 0 trong requestAnimationFrame. Đây là xấp xỉ thời điểm tiêu đề sẵn sàng hiển thị. Không đo pixel thực tế, toàn bộ ảnh hay thiết bị cảm ứng. Cache server đã ấm. Nhóm hover không tính 250 ms trước click. Tải trước chuyển một phần công việc sang lúc rê chuột và có thể tốn thêm request khi người đọc bỏ qua bài.

## Chi phí truy vấn và phản hồi server

Cùng lượt chạy với Chrome, đo RSC trước khi mở trình duyệt. Số liệu là ms từ fetch tới nhận đủ body, p50 và p95 theo thứ hạng gần nhất. SQL đếm số lần gọi pg.Pool.query trung bình mỗi request, bao gồm cả việc lấy bài cũ.

| Trường hợp | Số mẫu mỗi bản | p50 trước → sau | p95 trước → sau | SQL trước → sau |
|---|---:|---:|---:|---:|
| Mở bài chưa có cache | 30 | 34,20 → 31,89 | 55,19 → 46,86 | 3 → 1 |
| Mở lại bài | 60 | 17,50 → 17,53 | 25,22 → 20,72 | 0 → 0 |
| Danh sách đã có cache | 60 | 15,18 → 15,07 | 18,14 → 19,51 | 0 → 0 |
| Trang chủ đã có cache | 60 | 17,79 → 17,69 | 23,95 → 21,62 | 0 → 0 |

GET /blog đầu tiên từ server mới mở dùng 4 → 3 truy vấn, 408 → 356 ms. Đây chỉ là một mẫu gồm khởi động, không suy ra phần trăm tăng tốc. Lượt trước khi thêm Chrome cũng cho thấy 3 → 1 truy vấn khi mở bài mới, p50 37,42 → 31,19 ms. Cache bài mới trống nhưng kết nối và settings đã được làm nóng bởi /blog. Không mô phỏng cold start Neon hoặc Vercel.

## Điều gì thay đổi

- Gộp slug và tiêu đề bài cũ vào SQL chi tiết qua truy vấn con, giữ điều kiện listed và ngày đăng cũ hơn. Chỉ lấy bài chính khi readable. Không gửi nội dung riêng tư qua cache dùng chung.
- Không đọc bình luận, đếm like, kiểm tra lượt thích hay tạo cookie khách. Gỡ giao diện và API công khai tương ứng, giữ dữ liệu lịch sử. Dùng lại kết quả parse Markdown cho mục lục và phần thân.
- Đếm tag từ các bài đã liệt kê trên trang chủ và blog, tránh query riêng. Cần xem lại cách đếm này nếu chuyển sang phân trang phía server.
- Thêm loading.tsx và tải trước khi hover hoặc focus vào thẻ bài. RSC danh sách tăng từ 21.799 lên 22.770 byte, bài tăng từ 17.282 lên 17.887 byte. Trung vị server lúc cache ấm gần như không đổi. Chưa có cơ sở để tăng TTL hoặc thêm index.

## Cách chạy lại

1. Build riêng master và bản tối ưu bằng npm run build với dependencies riêng cho từng workspace. Node 22.18, Next 16.5 trên Windows. Dừng tiến trình khác dùng cùng build. Để trống cổng 15439.
2. Để đo Chrome, cài playwright-core@1.66.1 bằng npm install --prefix .data/nav-tools --ignore-scripts playwright-core@1.66.1 trong bản tối ưu. Dùng Chrome cài trên máy.
3. Từ thư mục gốc từng bản, chạy node với đường dẫn tuyệt đối tới scripts/bench-navigation.mjs của bản tối ưu và cờ --browser. Bỏ cờ để chỉ đo server. Chạy master trước rồi tới bản tối ưu.
4. Script tạo PGlite trong RAM từ migrations và seed, thêm 30 bài có nội dung giống nhau với slug và thời điểm khác nhau, tách fetch-cache rồi khôi phục khi thoát bình thường. Gửi RSC=1 lần lượt cho /blog, 30 bài khác nhau, hai lượt đọc lại, danh sách và trang chủ. Kiểm tra lỗi RSC, tiêu đề, link bài cũ và trạng thái khách. Dữ liệu mẫu chỉ dùng để kiểm soát điều kiện so sánh, không đại diện độ trễ database thật.

---

Các ghi chép dưới đây thuộc khảo sát ban đầu trước tối ưu. Chúng dùng môi trường khác và không dùng để tính mức cải thiện ở trên.
## Khảo sát ban đầu trên 3895d65

## Kết quả chính

Chi phí rõ nhất khi mở bài là chờ PostgreSQL qua mạng. Với cùng bài đã có cache, cookie khách làm thời gian nhận đủ phản hồi RSC tăng từ 19 lên 102 ms. Truy vấn kiểm tra lượt thích mất khoảng 87 ms. Khách chưa từng thích hay bình luận có thể chưa có cookie này. Vì vậy kết quả chỉ giải thích một phần hiện tượng.

Chưa có dấu hiệu TypeScript gây chậm khi chạy bản build. Next.js trả trang khá nhanh trong các mẫu đã có cache, nhưng cách ứng dụng chờ dữ liệu có thể khiến người đọc thấy trang đứng yên sau khi bấm.

## Số đo local

Mỗi hàng gồm 7 GET tuần tự. Cột đầu là thời gian nhận đủ lần đầu của nhóm. Hai cột sau là trung vị của cả 7 lần, đơn vị ms. Thời gian tới header dùng làm xấp xỉ TTFB.

| Yêu cầu | Lần đầu | Tới header | Nhận đủ |
|---|---:|---:|---:|
| /blog HTML sau khởi động | 58 | 34 | 38 |
| Bài HTML, không cookie | 708 | 23 | 28 |
| Cùng bài HTML, có cookie | 153 | 100 | 105 |
| Bài RSC, không cookie | 26 | 12 | 19 |
| Cùng bài RSC, có cookie | 102 | 16 | 102 |
| /about HTML | 29 | 16 | 20 |
| / HTML | 44 | 21 | 26 |

Trước bảng, GET /blog đầu tiên sau khởi động mất 423 ms, không ghi nhận SQL trong lúc trả trang. Không thể quy toàn bộ thời gian này cho DB. Lần mở bài 708 ms có ba lần gọi pool mất 606, 616 và 620 ms. Các khoảng này chồng nhau, có thể gồm làm mới cache nền và mở kết nối. Không cộng ba số hay coi đây là thời gian thực thi SQL thuần.

Ba kết nối pg độc lập mất 1663, 647 và 602 ms. Mỗi kết nối chạy SELECT 1 tuần tự 10 lần, khoảng 80–94 ms trên tổng 30 mẫu. Chưa xác định Neon có ngủ hay không. Chưa có bằng chứng cần thêm index. Riêng RSC có cookie, header tới sớm dù dữ liệu còn đang tải. Chỉ theo dõi TTFB sẽ bỏ sót phần chờ này.

## Cách đo lại và giới hạn

Node 22.18, Next 16.5, Windows, bản production sẵn trong apps/web/.next ngày 19/12, chưa xác nhận trùng hoàn toàn HEAD. Dùng Next programmatic server dev=false trên loopback, kết nối Neon pooled ap-southeast-1 từ máy local. Không xoá cache. Đo bằng performance.now() trước fetch, khi nhận header và sau response.text(). Theo dõi thời gian Promise của pg.Pool.query trong tiến trình đo, gồm cả chờ pool. Truy vấn nền có thể hoàn thành ở yêu cầu kế tiếp.

Chọn bài mới nhất có listed và readable trong live_posts, xác nhận đường dẫn có trong HTML /blog. Thực hiện theo thứ tự bảng, dùng cookie ctcd_vid UUID giả, không đăng nhập. RSC dùng header RSC=1 để mô phỏng tải dữ liệu, thiếu router state và prefetch của trình duyệt. Mẫu nhỏ, không suy ra p95 production, thời gian từ click đến khi đọc được bài, chi phí JS, ảnh hay độ trễ môi trường dev.

## Khi đổi bài và khi ngừng đọc 32 giây

Ở tiến trình mới, mở lần lượt 5 bài mới nhất qua RSC không cookie. Thời gian nhận đủ là 71, 657, 120, 128, 119 ms. Bài đầu đã mở ở lượt đo trước và không ghi nhận SQL. Bốn bài kế đều ghi nhận ba lần gọi pool mỗi bài. Bài thứ hai có lần gọi dài nhất 614 ms, ba bài sau chỉ 86–91 ms. Đây là tình huống khách mới cũng gặp được.

Trở lại bài đầu với cookie mất 107 ms. Đợi 32 giây rồi đo lại cùng bài theo thứ tự sau.

| RSC | Header (ms) | Nhận đủ (ms) | Pool (ms) |
|---|---:|---:|---:|
| Không cookie | 31 | 40 | Không thấy SQL |
| Có cookie | 27 | 646 | 619 |
| Có cookie ngay sau đó | 20 | 106 | 86 |

Chênh lệch 540 ms gần bằng phần tăng 533 ms tại pool. Phù hợp với idleTimeoutMillis 30 giây, max 5 trong packages/core/src/db.ts. Chỉ có một chu kỳ nghỉ, chưa tách riêng DNS, TLS, bắt tay Postgres và thực thi SQL.

Một lượt thăm dò lấy href đầu tiên của /blog trả 404. Không tái hiện được với bài mới nhất ở các lượt sau. Loại mẫu lỗi khỏi bảng và cần kiểm tra lại tính nhất quán của cache danh sách và chi tiết nếu gặp lại.

## Ưu tiên thử nghiệm

1. **Đo trên deployment đang dùng.** So vùng chạy hàm với Neon Singapore. apps/web/vercel.json không ghi vùng. Nếu khác vùng, thử đặt gần DB trên preview rồi đo lại. Ghi riêng thời gian lấy kết nối và chạy SQL, đo cả khi mở ngay và sau 32 giây. Không tăng pool hoặc giữ kết nối lâu hơn khi chưa biết giới hạn và vòng đời instance.
2. **Cho nội dung hiện trước.** Trong apps/web/app/(public)/(site)/blog/[slug]/page.tsx, sau load và Promise.all còn await hasLiked khi có ctcd_vid và bài không được bảo vệ. Tách nút thích vào Suspense riêng, giữ trạng thái cá nhân theo request. Thử tách bình luận và bài cũ tương tự nếu còn chặn nội dung. Giữ kiểm tra quyền trước khi gửi bài. Không cache chung phiên, bản nháp hay trạng thái thích.
3. **Phản hồi ngay khi bấm.** PostList.tsx đã dùng Link. Route đọc cookies qua lib/viewer.ts, chưa có loading.tsx. Thử thêm loading.tsx cho blog và chi tiết để Next có thể tải trước phần giao diện chờ. Đo riêng lúc hiện giao diện chờ và lúc hiện tiêu đề, nội dung. Tránh tải trước toàn bộ bài trên danh sách vì có thể tăng truy vấn.
4. **Kiểm tra cache trước khi đổi SQL.** apps/web/lib/data.ts đã dùng React cache và unstable_cache với TTL 300 giây cho dữ liệu công khai. Đo tỷ lệ trúng cache theo slug, tần suất revalidate và dữ liệu truyền. BlogExplorer.tsx lọc, sắp xếp và hiển thị thêm tại client bằng slice. Nếu chỉ nút xem thêm chậm, kiểm tra React render và kích thước danh sách trước. listPosts hiện lấy toàn bộ bài listed. Cân nhắc phân trang phía server khi có bằng chứng danh sách lớn.
5. **Xác nhận trong trình duyệt.** So sánh dev, production local mới build và deployment trên cùng thiết bị. Thử trang chủ → blog → bài mới → quay lại → bài khác, thêm /about làm đối chứng. Tách khách mới, khách có cookie và tài khoản đăng nhập vì getAdmin và getPostPreview có thể thêm truy vấn. Ghi ít nhất 30 lượt mỗi nhóm trước và sau từng thay đổi, báo p50/p95 từ click đến phản hồi đầu và nội dung hiển thị, thời gian RSC, số truy vấn và lỗi. Nếu RSC nhanh mà click vẫn chậm, xem long task, hydration và tài nguyên trong Performance trace.

## Sau redeploy ngày 22/12/2026

Đo https://coderthichchoidan.vercel.app bằng Node fetch từ Nhật, không đăng nhập, không cookie. Cả 21 GET trả 200, x-vercel-id bắt đầu bằng kix1::sin1, phù hợp với cấu hình Singapore. GET HTML /blog đầu tiên mất 626 ms tới header và 703 ms nhận đủ, có thể gồm thiết lập kết nối. Chưa có mẫu production trước redeploy trên đúng domain để tính mức cải thiện.

Sau HTML, gửi RSC=1 tuần tự 4 lần mỗi URL, ba bài là ba href /blog/... khác nhau đầu tiên trong HTML. Content-Type text/x-component. Đơn vị ms tới khi nhận đủ.

| Trang | Bốn lần đo | Trung vị |
|---|---|---:|
| /blog | 127, 178, 131, 125 | 129 |
| Bài 1 | 202, 133, 141, 126 | 137 |
| Bài 2 | 136, 126, 121, 126 | 126 |
| Bài 3 | 123, 137, 128, 124 | 126 |
| /about | 130, 117, 120, 144 | 125 |

Trung vị gộp 12 lượt bài là 127 ms. x-vercel-cache MISS chỉ cho biết bộ nhớ đệm phản hồi của Vercel, chưa xác định được cache dữ liệu bên trong Next.js. Các số này chưa đo thời gian hiển thị trong trình duyệt hay phiên admin.

### Điều chỉnh ưu tiên sau redeploy

- Đo cùng thao tác bằng trình duyệt đăng nhập và cửa sổ ẩn danh. Trong packages/core/src/auth/session.ts và team.ts, phiên hợp lệ cần đọc sessions rồi tra quyền qua getTeamRole. Trang bài viết tiếp tục gọi getPostPreview. Nếu phiên đăng nhập chậm, thử gộp hai truy vấn phiên và quyền, giữ nguyên kiểm tra hết hạn, owner, quyền đã thu hồi và quyền xem nháp. getAdmin đã được React cache trong request.
- Trong load(slug), thử bắt đầu getPost công khai song song với getAdmin, vẫn ưu tiên nháp được phép xem. generateMetadata cũng gọi getPost nên đo trace trước để biết hai bước đã chồng nhau chưa.
- Ưu tiên loading.tsx và Suspense như trên. Với SiteHeader và PostList đã dùng Link, thử tải trước khi hover hoặc focus nếu vẫn phải chờ. So số request và lượng dữ liệu tải thừa trước khi mở rộng. Đo riêng click tới tiêu đề thật để tránh đánh đồng hiển thị skeleton với tải xong bài.


