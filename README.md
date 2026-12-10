# Lecture Dub

Trình phát bài giảng **lồng tiếng & phụ đề song ngữ** cho video YouTube — kèm khung "chữ trên bảng" được vẽ lại bằng
tiếng Việt, thẻ giải thích thuật ngữ và chia chương. Không cần database: toàn bộ nội dung là file JSON trong repo,
do Claude agent tạo và chỉnh sửa.

**Xem trực tuyến:** https://vannguyen799.github.io/lecture-dub/

Đang có: playlist **Game Theory** (Predictive History, GS. Jiang Xueqin) — 29 bài, làm dần từng bài.

## Tính năng

| | |
|---|---|
| Video | Nhúng YouTube (mặc định) hoặc file tự host (R2…); `?video=<url>` để thử nguồn khác |
| Giọng lồng | Phát theo từng câu, khớp thời gian với khẩu hình người nói; nhiều giọng cho mỗi ngôn ngữ |
| Âm thanh | Chỉnh / tắt tiếng gốc chạy song song với giọng lồng; nhạc nền có bài mặc định |
| Phụ đề | Dải phụ đề dưới video (không che hình): bản dịch + câu gốc tiếng Anh |
| Trên bảng | Nội dung trên bảng/slide được vẽ lại thành sơ đồ (tiêu đề, `A → B`, `A = B`, bảng số liệu, gạch ✗…) |
| Thuật ngữ | Thẻ giải thích hiện lại mỗi lần thuật ngữ được nhắc — cả trong tiếng Anh lẫn bản dịch |
| Chương | Danh sách chương + vạch trên thanh thời gian |
| Playlist | Danh sách bài với trạng thái *Phụ đề gốc / Đã dịch / Lồng tiếng*, bài trước/sau, tự phát bài tiếp |
| Khác | Cài đặt trong popup (lưu trên trình duyệt), toàn màn hình giữ nguyên bảng & phụ đề, dùng tốt trên điện thoại |

Phím tắt: `Space`/`K` phát–dừng · `←`/`→` lùi/tới 5 giây · `F` toàn màn hình · `M` tắt/bật tiếng gốc · `Esc` đóng popup.

## Quy trình 2 đợt

1. **Đợt 1 — phân tích & dịch** (không tốn tiền TTS): nạp phụ đề YouTube, sửa lỗi nhận dạng giọng nói, chia câu theo
   chỗ người nói ngắt, dịch theo "ngân sách âm tiết" để khớp thời gian, vẽ lại nội dung trên bảng, viết thuật ngữ,
   chia chương, lập hồ sơ người nói và mô tả giọng lồng phù hợp. Kết quả là **bộ dữ liệu trung lập với giọng đọc** —
   từ đó tạo được bất kỳ giọng nào.
2. **Đợt 2 — tạo giọng** (khi có yêu cầu): chọn/thiết kế giọng từ mô tả, sinh âm thanh từng câu (miễn phí với VieNeu-TTS chạy
   offline trên CPU, hoặc ElevenLabs, Edge, Piper…). Chỉ câu nào sửa mới phải sinh lại.

Chi tiết cho agent: [`AGENTS.md`](AGENTS.md) và các skill trong [`.claude/skills/`](.claude/skills).

## Chạy local

```bash
pnpm install
pnpm dev          # http://localhost:3210
pnpm build        # xuất web tĩnh ra out/
pnpm test         # vitest (các hàm thuần trong lib/)
pnpm typecheck
```

Cấu hình cho CLI: chép `.env.example` → `.env` (khoá ElevenLabs, cookies cho yt-dlp nếu YouTube chặn IP máy chủ).

## CLI nội dung — `pnpm dub`

```text
ingest <youtube-url> --slug <slug> [--lang vi]          nạp 1 video (phụ đề gốc + câu cần dịch)
ingest-playlist <playlist-url> --slug <slug> [--skip id] nạp cả playlist (tự chờ khi YouTube giới hạn)
prepare <slug>                                           tải bản làm việc + ảnh ghép khung hình cho đợt 1
clean <slug>                                             xoá bản làm việc
tts <slug> <lang> <voiceId> [--ids 1,2] [--force]        sinh giọng lồng (đợt 2, có cache)
validate [slug]                                          kiểm tra toàn bộ nội dung
voices [--search x] · sample <provider> <voice> "câu"   tìm / nghe thử giọng
```

## Cấu trúc

```text
app/                 trang: danh sách, playlist (/p/…), video (/v/…)
components/player/   player: nguồn video, đồng bộ giọng lồng, bảng, popup
lib/                 kiểu dữ liệu, đọc nội dung, timeline, cú pháp bảng, xếp clip
cli/                 công cụ nội dung (ingest, prepare, tts, validate…)
content/             dữ liệu JSON: playlists/, videos/<slug>/{video, source, words, fixes, langs/<code>/…}
public/media/        file âm thanh giọng lồng
.claude/             tài liệu & skill cho agent (dịch, thuật ngữ, vẽ bảng, giọng, quy trình)
```

Mô hình dữ liệu: [`.claude/docs/content-model.md`](.claude/docs/content-model.md) ·
dữ liệu cho giọng: [`.claude/docs/voice-data.md`](.claude/docs/voice-data.md) ·
player: [`.claude/docs/player.md`](.claude/docs/player.md).

## Triển khai

Mỗi lần push lên `main`, GitHub Actions ([`pages.yml`](.github/workflows/pages.yml)) kiểm tra nội dung, build web tĩnh
với `NEXT_PUBLIC_BASE_PATH=/lecture-dub` rồi đưa lên GitHub Pages. Web là file tĩnh nên host được ở bất kỳ đâu
(Cloudflare Pages, R2, nginx…).

## Bản quyền

Video gốc thuộc về tác giả và được phát qua trình nhúng của YouTube. Repo này chỉ chứa bản dịch, phụ đề, ghi chú và
giọng lồng phục vụ mục đích học tập.
