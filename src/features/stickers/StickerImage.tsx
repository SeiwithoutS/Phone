import { imageSource } from '../../runtime/files'
import type { StickerInput } from './library'

export function StickerImage({ sticker, className = '' }: { sticker: Pick<StickerInput, 'url'>; className?: string }) {
  const source = imageSource(sticker.url)
  return <span className={'sticker-library-image ' + className}>
    {source && <img src={source} alt="" loading="lazy" />}
  </span>
}
