import type { Metadata } from 'next'
import Link from 'next/link'
import LangSwitch from '@/components/i18n/LangSwitch'
import Player from '@/components/player/Player'
import Episodes, { thumb } from '@/components/site/Episodes'
import { listVideos, loadVideo, videoMeta } from '@/lib/content'

export const dynamicParams = false

export function generateStaticParams() {
  return listVideos().map((v) => ({ slug: v.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  return { title: `${loadVideo(slug).video.title} · Lecture Dub` }
}

export default async function VideoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const bundle = loadVideo(slug)
  return (
    <main>
      <header className="site">
        {bundle.playlist ? (
          <Link href={`/p/${bundle.playlist.slug}/`}>
            ← {bundle.playlist.title} · {bundle.playlist.index + 1}/{bundle.playlist.items.length}
          </Link>
        ) : (
          <Link href="/">← Lecture Dub</Link>
        )}
        <h1>{bundle.video.title}</h1>
        <LangSwitch />
      </header>
      <Player bundle={bundle} />
      {bundle.video.description && <p className="desc">{bundle.video.description}</p>}
      {bundle.playlist && (
        <>
          <div className="section-title">{bundle.playlist.title}</div>
          <Episodes
            current={slug}
            items={bundle.playlist.items.map((it) => ({ ...it, thumb: thumb(videoMeta(it.slug).sources) }))}
          />
        </>
      )}
    </main>
  )
}
