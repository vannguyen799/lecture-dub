import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { HtmlLang } from '@/components/i18n/useT'
import './globals.css'

export const metadata: Metadata = {
  title: 'Lecture Dub',
  description: 'Dubbed lectures with bilingual subtitles and term explanations',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <HtmlLang />
        {children}
      </body>
    </html>
  )
}
