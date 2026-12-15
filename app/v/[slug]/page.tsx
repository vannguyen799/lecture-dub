import type { Metadata } from 'next'
import Link from 'next/link'
import LangSwitch from '@/components/i18n/LangSwitch'
import { Loc } from '@/components/i18n/useT'
import Player from '@/components/player/Player'
import Episodes, { thumb } from '@/components/site/Episodes'
import { listVideos, loadVideo, videoMeta } from '@/lib/content'
import { localize } from '@/lib/i18n'

export const dynamicParams = false

export function generateStaticParams() {
  return listVideos().map((v) => ({ slug: v.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const v = videoMeta(slug)
  return { title: `${localize(v.title, v.i18n, 'en', 'title')} · Lecture Dub` }
}

export default async function VideoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const bundle = loadVideo(slug)
  return (
    <main>
      <header className="site">
        {bundle.playlist ? (
          <Link href={`/p/${bundle.playlist.slug}/`}>
            ← <Loc text={bundle.playlist.title} i18n={bundle.playlist.i18n} field="title" /> · {bundle.playlist.index + 1}/
            {bundle.playlist.items.length}
          </Link>
        ) : (
          <Link href="/">← Lecture Dub</Link>
        )}
        <h1>
          <Loc text={bundle.video.title} i18n={bundle.video.i18n} field="title" />
        </h1>
        <LangSwitch />
      </header>
      <Player bundle={bundle} />
      {bundle.video.description && (
        <p className="desc">
          <Loc text={bundle.video.description} i18n={bundle.video.i18n} field="description" />
        </p>
      )}
      {bundle.playlist && (
        <>
          <div className="section-title">
            <Loc text={bundle.playlist.title} i18n={bundle.playlist.i18n} field="title" />
          </div>
          <Episodes
            current={slug}
            items={bundle.playlist.items.map((it) => ({ ...it, thumb: thumb(videoMeta(it.slug).sources) }))}
          />
        </>
      )}
    </main>
  )
}
