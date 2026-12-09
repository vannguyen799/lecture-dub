# lecture-dub

Trình phát bài giảng lồng tiếng: video YouTube (hoặc tự host), giọng lồng theo từng câu, phụ đề song ngữ,
khung chữ trên bảng và thẻ thuật ngữ. Không cần database: nội dung là JSON trong `content/`, do Claude agent quản lý.

```bash
pnpm install
pnpm dev                 # http://localhost:3210
pnpm build               # static export → out/ (deploy anywhere: Cloudflare Pages, R2, nginx)
pnpm dub                 # content CLI: ingest | tts | validate | voices | sample
```

Cấu hình: copy `.env.example` → `.env`. Quy trình và quy tắc: `AGENTS.md`.
