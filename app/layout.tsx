import type { Metadata } from 'next'
import {
  Barlow_Condensed,
  Caveat,
  Comic_Neue,
  Fraunces,
  Fredoka,
  Inter,
  Kalam,
  Lexend,
  Noto_Sans_SC,
  Nunito,
  Nunito_Sans,
  Space_Mono,
} from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import { Toaster } from 'sonner'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const nunito = Nunito({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-nunito',
})
const nunitoSans = Nunito_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-nunito-sans',
})
const notoSansSc = Noto_Sans_SC({
  weight: ['500', '700'],
  variable: '--font-noto-sans-sc',
  preload: false,
})
const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-fraunces',
})
const lexend = Lexend({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-lexend',
})
const fredoka = Fredoka({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-fredoka',
})
const comicNeue = Comic_Neue({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-comic-neue',
})
const kalam = Kalam({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-kalam',
})
const caveat = Caveat({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-caveat',
})
const spaceMono = Space_Mono({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-space-mono' })
const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-barlow-condensed',
})

export const metadata: Metadata = {
  title: 'ESL Classroom Games - Teacher Ricky',
  description: 'ESL classroom games hub: timed vocabulary quizzes and more activities for teachers and students',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${nunito.variable} ${nunitoSans.variable} ${notoSansSc.variable} ${fraunces.variable} ${lexend.variable} ${fredoka.variable} ${comicNeue.variable} ${kalam.variable} ${caveat.variable} ${spaceMono.variable} ${barlowCondensed.variable} font-sans antialiased`}
        suppressHydrationWarning
      >
        {children}
        <Toaster theme="dark" position="top-center" />
        <Analytics />
      </body>
    </html>
  )
}
