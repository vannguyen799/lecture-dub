import type { Metadata } from 'next'
import Link from 'next/link'
import LangSwitch from '@/components/i18n/LangSwitch'
import { Loc, T } from '@/components/i18n/useT'
import Episodes, { thumb } from '@/components/site/Episodes'
import { listPlaylists, playlistItems, videoMeta } from '@/lib/content'
import { localize } from '@/lib/i18n'

export const dynamicParams = false

export function generateStaticParams() {
  return listPlaylists().map((p) => ({ slug: p.slug }))
}

const get = (slug: string) => listPlaylists().find((p) => p.slug === slug)!

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const p = get(slug)
  return { title: `${localize(p.title, p.i18n, 'en', 'title')} · Lecture Dub` }
}

export default async function PlaylistPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const p = get(slug)
  const items = playlistItems(p).map((it) => ({ ...it, thumb: thumb(videoMeta(it.slug).sources) }))
  const done = items.filter((i) => i.status !== 'ingested').length
  return (
    <main>
      <header className="site">
        <Link className="crumb" href="/">← Lecture Dub</Link>
        <h1>
          <Loc text={p.title} i18n={p.i18n} field="title" />
        </h1>
        <span className="count">
          <T k="site.lessonsDone" v={{ n: items.length, done }} />
        </span>
        <LangSwitch />
      </header>
      {p.description && (
        <p className="desc">
          <Loc text={p.description} i18n={p.i18n} field="description" />
        </p>
      )}
      <Episodes items={items} />
    </main>
  )
}
