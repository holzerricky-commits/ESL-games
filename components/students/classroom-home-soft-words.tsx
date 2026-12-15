'use client'

import type { WelcomeSoftWordTile } from '@/lib/students/learning-vault-view'

export function ClassroomHomeSoftWords({ tiles }: { tiles: readonly WelcomeSoftWordTile[] }) {
  if (tiles.length === 0) return null
  return (
    <section className="book-launch-soft" aria-label="Words to review">
      <p className="book-launch-soft__kicker">Warm up</p>
      <ul className="book-launch-soft__row">
        {tiles.map((tile) => (
          <li key={tile.wordKey} className="book-launch-soft__item">
            <div className="book-launch-soft__token">
              <div className="book-launch-soft__art">
                {tile.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- vault pictures are mixed local/remote URLs
                  <img src={tile.imageUrl} alt="" className="book-launch-soft__img" />
                ) : (
                  <span className="book-launch-soft__letter" aria-hidden>
                    {tile.word.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
              <p className="book-launch-soft__word">{tile.word}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
