import Link from 'next/link'
import { listLangs, listVideos } from '@/lib/content'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export default function Home() {
  const videos = listVideos()
  return (
    <main>
      <header className="site">
        <h1>Lecture Dub</h1>
        <span className="crumb">{videos.length} video</span>
      </header>
      <div className="grid">
        {videos.map((v) => {
          const yt = v.sources.find((s) => s.type === 'youtube')
          const poster = yt ? `https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg` : v.sources.find((s) => s.type === 'url')?.poster
          return (
            <Link key={v.slug} href={`/v/${v.slug}/`} className="tile">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {poster ? <img src={poster} alt="" /> : <img alt="" />}
              <div className="meta">
                <h2>{v.title}</h2>
                <p>
                  {fmt(v.duration)} · {listLangs(v.slug).join(', ')}
                </p>
              </div>
            </Link>
          )
        })}
        {!videos.length && <p>Chưa có video. Xem AGENTS.md → quy trình thêm video mới.</p>}
      </div>
    </main>
  )
}
