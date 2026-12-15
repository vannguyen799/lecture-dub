import type { Metadata } from 'next'
import Link from 'next/link'
import LangSwitch from '@/components/i18n/LangSwitch'
import { T } from '@/components/i18n/useT'
import Episodes, { thumb } from '@/components/site/Episodes'
import { listPlaylists, playlistItems, videoMeta } from '@/lib/content'

export const dynamicParams = false

export function generateStaticParams() {
  return listPlaylists().map((p) => ({ slug: p.slug }))
}

const get = (slug: string) => listPlaylists().find((p) => p.slug === slug)!

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  return { title: `${get(slug).title} · Lecture Dub` }
}

export default async function PlaylistPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const p = get(slug)
  const items = playlistItems(p).map((it) => ({ ...it, thumb: thumb(videoMeta(it.slug).sources) }))
  const done = items.filter((i) => i.status !== 'ingested').length
  return (
    <main>
      <header className="site">
        <Link href="/">← Lecture Dub</Link>
        <h1>{p.title}</h1>
        <span className="crumb">
          <T k="site.lessonsDone" v={{ n: items.length, done }} />
        </span>
        <LangSwitch />
      </header>
      {p.description && <p className="desc">{p.description}</p>}
      <Episodes items={items} />
    </main>
  )
}
