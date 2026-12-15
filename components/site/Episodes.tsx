import Link from 'next/link'
import { Loc, T } from '@/components/i18n/useT'
import type { PlaylistItemRef, VideoSourceRef } from '@/lib/types'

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
          <span className="t">
            <Loc text={it.title} i18n={it.i18n} field="title" short />
          </span>
          <span className={`s ${it.status}`}>
            <T k={`status.${it.status}`} />
          </span>
        </Link>
      ))}
    </div>
  )
}
