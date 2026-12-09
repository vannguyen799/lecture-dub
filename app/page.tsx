import Link from 'next/link'
import { STATUS_LABEL, thumb } from '@/components/site/Episodes'
import { listLangs, listPlaylists, listVideos, playlistItems, videoStatus } from '@/lib/content'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export default function Home() {
  const playlists = listPlaylists()
  const inPlaylist = new Set(playlists.flatMap((p) => p.items))
  const videos = listVideos().filter((v) => !inPlaylist.has(v.slug))
  return (
    <main>
      <header className="site">
        <h1>Lecture Dub</h1>
      </header>
      {playlists.length > 0 && (
        <>
          <div className="section-title">Playlist</div>
          <div className="grid">
            {playlists.map((p) => {
              const items = playlistItems(p)
              const first = listVideos().find((v) => v.slug === p.items[0])
              const done = items.filter((i) => i.status !== 'ingested').length
              return (
                <Link key={p.slug} href={`/p/${p.slug}/`} className="tile">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={first ? thumb(first.sources) : undefined} alt="" />
                  <div className="meta">
                    <h2>{p.title}</h2>
                    <p>
                      {items.length} bài · {done} đã dịch
                    </p>
                  </div>
                </Link>
              )
            })}
          </div>
        </>
      )}
      {videos.length > 0 && (
        <>
          <div className="section-title">Video lẻ</div>
          <div className="grid">
            {videos.map((v) => (
              <Link key={v.slug} href={`/v/${v.slug}/`} className="tile">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumb(v.sources)} alt="" />
                <div className="meta">
                  <h2>{v.title}</h2>
                  <p>
                    {fmt(v.duration)} · {listLangs(v.slug).join(', ')}
                    <span className="status">{STATUS_LABEL[videoStatus(v.slug)]}</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
      {!playlists.length && !videos.length && <p>Chưa có video. Xem AGENTS.md → quy trình thêm video mới.</p>}
    </main>
  )
}
