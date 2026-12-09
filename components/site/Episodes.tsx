import Link from 'next/link'
import type { PlaylistItemRef, VideoSourceRef } from '@/lib/types'

export const STATUS_LABEL: Record<PlaylistItemRef['status'], string> = {
  ingested: 'Phụ đề gốc',
  translated: 'Đã dịch',
  voiced: 'Lồng tiếng',
}

export const thumb = (sources: VideoSourceRef[]) => {
  const yt = sources.find((s) => s.type === 'youtube')
  return yt ? `https://i.ytimg.com/vi/${yt.id}/mqdefault.jpg` : sources.find((s) => s.type === 'url')?.poster
}

export default function Episodes({ items, current }: { items: (PlaylistItemRef & { thumb?: string })[]; current?: string }) {
  return (
    <div className="episodes">
      {items.map((it, i) => (
        <Link key={it.slug} href={`/v/${it.slug}/`} className={`episode ${it.slug === current ? 'current' : ''}`}>
          <span className="n">{i + 1}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={it.thumb} alt="" loading="lazy" />
          <span className="t">{it.title}</span>
          <span className={`s ${it.status}`}>{STATUS_LABEL[it.status]}</span>
        </Link>
      ))}
    </div>
  )
}
