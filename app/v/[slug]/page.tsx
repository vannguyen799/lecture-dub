import type { Metadata } from 'next'
import Link from 'next/link'
import Player from '@/components/player/Player'
import { listVideos, loadVideo } from '@/lib/content'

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
        <Link href="/">← Lecture Dub</Link>
        <h1>{bundle.video.title}</h1>
      </header>
      <Player bundle={bundle} />
      {bundle.video.description && <p className="desc">{bundle.video.description}</p>}
    </main>
  )
}
